// ── The GitHub port for "Ask for a change" ───────────────────────────────────
//
// The service never touches the network. It is handed a `GitHubPort`, and every
// test hands it a synthetic one. `createGitHubPort` is the real implementation a
// deployment would use; it is the ONLY place that builds a request, and it
// builds them only against fixed hosts:
//
//   • api.github.com            — Issues (authenticated) and public Pulls /
//                                 Actions reads (ANONYMOUS)
//   • raw.githubusercontent.com — the published binary, size-capped, ANONYMOUS
//
// ── Which requests carry the Issues token ───────────────────────────────────
// The bot's installation token is limited to Issues write on the one repository,
// and it is sent ONLY to the Issues endpoints (create, label, issue / event /
// comment / marker reads). The Pulls and Actions endpoints would need their own
// scopes if a fine-grained credential were attached, but the repository is public
// and they answer anonymously, so those requests — and the Raw fetch — carry NO
// Authorization header at all. A test pins this.
//
// Redirects are never followed (`redirect: "manual"`): a 3xx is a failure, so a
// moved or hijacked address cannot carry a request somewhere unreviewed.
//
// ── How a failed WRITE is classified ────────────────────────────────────────
// This is what makes "never a second POST" decidable:
//   • `GhDefiniteError` — the write provably did not happen. Either GitHub's API
//     answered with an explicit refusal (a listed 4xx status AND its JSON error
//     body), or no request was ever sent because the installation token could not
//     be obtained. Safe to retry on an explicit action.
//   • `GhAmbiguousError` — anything else: no answer, a timeout, a transport loss,
//     a redirect, a 5xx, an unreadable success body, an unlisted or unexplained
//     status. The write MAY have happened; it is ambiguous until reconciled, and
//     this layer never re-sends it (no refresh-and-repeat on a 401 either).
// Reads throw `GhAmbiguousError` for anything but a clean answer; the service
// treats that as "unavailable" and fails closed.

import {
  API_ORIGIN,
  BLOCK_MUNCHER_REPO,
  RAW_MAX_BYTES,
  RAW_ORIGIN,
  WORKFLOW_FILE,
  branchForIssue,
} from "./config.js";

export interface GhUser {
  login: string;
  id: number;
  type: string;
}
export interface GhIssue {
  number: number;
  id: number;
  state: "open" | "closed";
  title: string;
  body: string | null;
  user: GhUser;
  labels: string[];
  isPullRequest: boolean;
}
export interface GhComment {
  id: number;
  user: GhUser;
  body: string;
  createdAt: string;
  updatedAt: string;
}
export interface GhPull {
  number: number;
  state: "open" | "closed";
  merged: boolean;
  headSha: string;
  headRef: string;
  headRepo: string | null;
  baseRef: string;
  baseRepo: string;
}
export interface GhEvent {
  event: string;
  label: string | null;
  actor: GhUser | null;
  createdAt: string;
}
export interface GhRun {
  createdAt: string;
  status: string;
}
export interface GhWorkflowRun extends GhRun {
  id: number;
  title: string;
  path: string;
  event: string;
  branch: string;
  conclusion: string | null;
  attempt: number;
  actor: GhUser;
}

export type RawResult =
  | { kind: "ok"; bytes: Uint8Array }
  | { kind: "not-found" }
  | { kind: "too-large" }
  | { kind: "redirect" }
  | { kind: "error" };

export class GhDefiniteError extends Error {
  readonly status: number;
  constructor(status: number) {
    super("github write refused");
    this.name = "GhDefiniteError";
    this.status = status;
  }
}
export class GhAmbiguousError extends Error {
  constructor(message = "github outcome unknown") {
    super(message);
    this.name = "GhAmbiguousError";
  }
}

export type MarkerLookup =
  | { kind: "found"; issue: GhIssue }
  | { kind: "absent" }
  | { kind: "unavailable" };

export interface GitHubPort {
  /** POST one issue. Throws `GhDefiniteError` or `GhAmbiguousError`. */
  createIssue(input: { title: string; body: string }): Promise<GhIssue>;
  /** Look for the bot's own issue carrying this marker. Read-only. */
  findBotIssueByMarker(marker: string, sinceIso: string): Promise<MarkerLookup>;
  /** `null` when the issue does not exist. */
  getIssue(issueNumber: number): Promise<GhIssue | null>;
  /** Add ONE label. Throws `GhDefiniteError` or `GhAmbiguousError`. */
  addLabel(issueNumber: number, label: string): Promise<void>;
  postRetryComment(issueNumber: number, body: string): Promise<GhComment>;
  hasIssueProposal(issueNumber: number): Promise<boolean>;
  /** `null` when the list could not be read completely. */
  listIssueEvents(issueNumber: number): Promise<GhEvent[] | null>;
  /** `null` when the list could not be read completely. */
  listIssueComments(issueNumber: number): Promise<GhComment[] | null>;
  /** Anonymous. `null` when the pull request does not exist. */
  getPull(pullNumber: number): Promise<GhPull | null>;
  /** Anonymous. `complete: false` means the count cannot be trusted. */
  listWorkflowRuns(sinceIso: string): Promise<{ complete: boolean; runs: GhRun[] }>;
  /** Anonymous. The exact public workflow run, or null if it does not exist. */
  getWorkflowRun(runId: number): Promise<GhWorkflowRun | null>;
  /** Anonymous. Exact bytes of a public Raw URL, capped. Never follows a redirect. */
  fetchRaw(url: string, maxBytes: number): Promise<RawResult>;
}

// ── The real implementation ─────────────────────────────────────────────────

type FetchLike = (url: string, init?: Record<string, unknown>) => Promise<Response>;

const REQUEST_TIMEOUT_MS = 12_000;
const PAGE_LIMIT = 3;
const PER_PAGE = 100;
const USER_AGENT = "first-principles-engine-block-muncher-ask";

/** The statuses that, WITH a GitHub JSON error body, prove a write did not happen. */
const EXPLICIT_REFUSALS: ReadonlySet<number> = new Set([400, 401, 403, 404, 410, 422, 429]);

/** The one Raw address shape: fixed host, this repository, a full commit, the fixed path. */
const RAW_URL = new RegExp(
  `^${RAW_ORIGIN.replace(/[.]/g, "\\.")}/${BLOCK_MUNCHER_REPO}/[0-9a-f]{40}/assets/js/binary\\.js$`,
);

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function mapUser(v: unknown): GhUser {
  if (!isRecord(v) || typeof v.login !== "string" || typeof v.id !== "number") {
    throw new GhAmbiguousError("bad user");
  }
  return { login: v.login, id: v.id, type: typeof v.type === "string" ? v.type : "" };
}

export function mapIssue(v: unknown): GhIssue {
  if (
    !isRecord(v) ||
    typeof v.number !== "number" ||
    typeof v.id !== "number" ||
    (v.state !== "open" && v.state !== "closed") ||
    typeof v.title !== "string"
  ) {
    throw new GhAmbiguousError("bad issue");
  }
  const labels = Array.isArray(v.labels)
    ? v.labels.map((l) => (isRecord(l) && typeof l.name === "string" ? l.name : typeof l === "string" ? l : ""))
    : [];
  return {
    number: v.number,
    id: v.id,
    state: v.state,
    title: v.title,
    body: typeof v.body === "string" ? v.body : null,
    user: mapUser(v.user),
    labels: labels.filter((l) => l.length > 0),
    isPullRequest: isRecord(v.pull_request),
  };
}

function mapComment(v: unknown): GhComment {
  if (
    !isRecord(v) ||
    typeof v.id !== "number" ||
    typeof v.body !== "string" ||
    typeof v.created_at !== "string" ||
    typeof v.updated_at !== "string"
  ) {
    throw new GhAmbiguousError("bad comment");
  }
  return {
    id: v.id,
    user: mapUser(v.user),
    body: v.body,
    createdAt: v.created_at,
    updatedAt: v.updated_at,
  };
}

function mapPull(v: unknown): GhPull {
  if (!isRecord(v) || typeof v.number !== "number" || (v.state !== "open" && v.state !== "closed")) {
    throw new GhAmbiguousError("bad pull");
  }
  const head = isRecord(v.head) ? v.head : null;
  const base = isRecord(v.base) ? v.base : null;
  if (!head || !base || typeof head.sha !== "string" || typeof head.ref !== "string" || typeof base.ref !== "string") {
    throw new GhAmbiguousError("bad pull refs");
  }
  const repoName = (r: unknown): string | null =>
    isRecord(r) && typeof r.full_name === "string" ? r.full_name : null;
  return {
    number: v.number,
    state: v.state,
    merged: v.merged === true || typeof v.merged_at === "string",
    headSha: head.sha,
    headRef: head.ref,
    headRepo: repoName(head.repo),
    baseRef: base.ref,
    baseRepo: repoName(base.repo) ?? "",
  };
}

function mapEvent(v: unknown): GhEvent {
  if (!isRecord(v) || typeof v.event !== "string" || typeof v.created_at !== "string") {
    throw new GhAmbiguousError("bad event");
  }
  const actor =
    isRecord(v.actor) && typeof v.actor.login === "string" && typeof v.actor.id === "number"
      ? mapUser(v.actor)
      : null;
  const label = isRecord(v.label) && typeof v.label.name === "string" ? v.label.name : null;
  return { event: v.event, label, actor, createdAt: v.created_at };
}

/** A deadline for one request, with a fallback where `AbortSignal.timeout` is absent. */
function timeoutSignal(ms: number): AbortSignal | undefined {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ms);
  }
  if (typeof AbortController === "undefined") return undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms) as unknown as { unref?: () => void };
  timer.unref?.();
  return controller.signal;
}

export interface GitHubPortOptions {
  /**
   * The Issues-write installation token. Called once per Issues request, never
   * for a public read, and its failure is a "not sent" for a write.
   */
  getToken: () => Promise<string>;
  botLogin: string;
  fetchImpl?: FetchLike;
}

type Auth = "issues-token" | "anonymous";

export function createGitHubPort(options: GitHubPortOptions): GitHubPort {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const repoPath = `/repos/${BLOCK_MUNCHER_REPO}`;

  const send = async (
    method: "GET" | "POST",
    path: string,
    auth: Auth,
    body?: unknown,
  ): Promise<{ status: number; json: unknown }> => {
    let authorization: Record<string, string> = {};
    if (auth === "issues-token") {
      let token: string;
      try {
        token = await options.getToken();
      } catch {
        // No request has been made, so nothing could have been written.
        throw method === "POST" ? new GhDefiniteError(0) : new GhAmbiguousError("no credential");
      }
      authorization = { Authorization: `Bearer ${token}` };
    }
    let res: Response;
    try {
      res = await fetchImpl(`${API_ORIGIN}${path}`, {
        method,
        redirect: "manual",
        signal: timeoutSignal(REQUEST_TIMEOUT_MS),
        headers: {
          ...authorization,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
          "User-Agent": USER_AGENT,
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      });
    } catch {
      throw new GhAmbiguousError("no answer");
    }
    if (res.status >= 300 && res.status < 400) throw new GhAmbiguousError("redirect");
    if (res.status >= 500 || res.status === 408) throw new GhAmbiguousError("server");
    let json: unknown = null;
    try {
      json = await res.json();
    } catch {
      json = null;
    }
    return { status: res.status, json };
  };

  /**
   * A write's answer. 2xx with a readable body is success. Only a listed 4xx WITH
   * GitHub's JSON error body is a clean refusal; every other answer — an unreadable
   * success, an unlisted or unexplained status — may have written, so is ambiguous.
   */
  const write = async (path: string, body: unknown): Promise<unknown> => {
    const { status, json } = await send("POST", path, "issues-token", body);
    if (status >= 200 && status < 300) {
      if (json === null) throw new GhAmbiguousError("unreadable success");
      return json;
    }
    if (EXPLICIT_REFUSALS.has(status) && isRecord(json) && typeof json.message === "string") {
      throw new GhDefiniteError(status);
    }
    throw new GhAmbiguousError("unclear status");
  };

  const read = async (
    path: string,
    auth: Auth,
  ): Promise<{ status: number; json: unknown }> => {
    const answer = await send("GET", path, auth);
    if (answer.status === 404) return answer;
    if (answer.status < 200 || answer.status >= 300) throw new GhAmbiguousError("read refused");
    if (answer.json === null) throw new GhAmbiguousError("unreadable read");
    return answer;
  };

  const readPages = async (pathFor: (page: number) => string): Promise<unknown[] | null> => {
    const out: unknown[] = [];
    for (let page = 1; page <= PAGE_LIMIT; page += 1) {
      const { status, json } = await read(pathFor(page), "issues-token");
      if (status === 404 || !Array.isArray(json)) return null;
      out.push(...json);
      if (json.length < PER_PAGE) return out;
    }
    return null; // more pages than we are willing to trust
  };

  const readWorkflowRuns = async (query: string) => {
    const { status, json } = await read(
      repoPath + "/actions/workflows/" + encodeURIComponent(WORKFLOW_FILE) + "/runs?" + query,
      "anonymous",
    );
    if (status !== 200 || !isRecord(json) || !Array.isArray(json.workflow_runs) || !Number.isSafeInteger(json.total_count)) {
      throw new GhAmbiguousError("bad runs");
    }
    const runs: GhRun[] = json.workflow_runs.map((run) => {
      if (!isRecord(run) || typeof run.created_at !== "string" || typeof run.status !== "string") {
        throw new GhAmbiguousError("bad run");
      }
      return { createdAt: run.created_at, status: run.status };
    });
    return { complete: json.total_count === runs.length && runs.length < PER_PAGE, runs };
  };

  return {
    async createIssue(input) {
      return mapIssue(await write(`${repoPath}/issues`, { title: input.title, body: input.body }));
    },

    async findBotIssueByMarker(marker, sinceIso) {
      try {
        const rows = await readPages(
          (page) =>
            `${repoPath}/issues?creator=${encodeURIComponent(options.botLogin)}&state=all&sort=created&direction=desc&since=${encodeURIComponent(sinceIso)}&per_page=${PER_PAGE}&page=${page}`,
        );
        if (rows === null) return { kind: "unavailable" };
        const hits = rows
          .map(mapIssue)
          .filter((i) => !i.isPullRequest && (i.body ?? "").includes(`Request: ${marker}`));
        if (hits.length > 1) return { kind: "unavailable" };
        return hits.length === 1 ? { kind: "found", issue: hits[0] } : { kind: "absent" };
      } catch {
        return { kind: "unavailable" };
      }
    },

    async getIssue(issueNumber) {
      const { status, json } = await read(`${repoPath}/issues/${issueNumber}`, "issues-token");
      return status === 404 ? null : mapIssue(json);
    },

    async addLabel(issueNumber, label) {
      await write(`${repoPath}/issues/${issueNumber}/labels`, { labels: [label] });
    },

    async postRetryComment(issueNumber, body) {
      return mapComment(await write(repoPath + "/issues/" + issueNumber + "/comments", { body }));
    },

    async hasIssueProposal(issueNumber) {
      const branch = branchForIssue(issueNumber);
      const ref = await read(repoPath + "/git/ref/heads/" + branch, "anonymous");
      if (ref.status !== 404) return true;
      const { status, json } = await read(repoPath + "/pulls?state=all&per_page=1&head=" +
        encodeURIComponent(BLOCK_MUNCHER_REPO.split("/")[0] + ":" + branch), "anonymous");
      if (status !== 200 || !Array.isArray(json)) throw new GhAmbiguousError("unreadable proposal check");
      return json.length !== 0;
    },

    async listIssueEvents(issueNumber) {
      try {
        const rows = await readPages(
          (page) => `${repoPath}/issues/${issueNumber}/events?per_page=${PER_PAGE}&page=${page}`,
        );
        return rows === null ? null : rows.map(mapEvent);
      } catch {
        return null;
      }
    },

    async listIssueComments(issueNumber) {
      try {
        const rows = await readPages(
          (page) => `${repoPath}/issues/${issueNumber}/comments?per_page=${PER_PAGE}&page=${page}`,
        );
        return rows === null ? null : rows.map(mapComment);
      } catch {
        return null;
      }
    },

    async getPull(pullNumber) {
      const { status, json } = await read(`${repoPath}/pulls/${pullNumber}`, "anonymous");
      return status === 404 ? null : mapPull(json);
    },

    async listWorkflowRuns(sinceIso) {
      const lookback = "created=" + encodeURIComponent(">=" + sinceIso) + "&per_page=" + PER_PAGE;
      const [initial, retries] = await Promise.all([
        readWorkflowRuns(lookback + "&event=issues"),
        readWorkflowRuns(lookback + "&event=issue_comment&actor=" + encodeURIComponent(options.botLogin)),
      ]);
      return { complete: initial.complete && retries.complete, runs: [...initial.runs, ...retries.runs] };
    },

    async getWorkflowRun(runId) {
      if (!Number.isSafeInteger(runId) || runId < 1) throw new GhAmbiguousError("bad run id");
      const { status, json } = await read(repoPath + "/actions/runs/" + runId, "anonymous");
      if (status === 404) return null;
      if (!isRecord(json) || json.id !== runId || typeof json.display_title !== "string" ||
          typeof json.path !== "string" || typeof json.event !== "string" ||
          typeof json.head_branch !== "string" || typeof json.created_at !== "string" ||
          typeof json.status !== "string" || (json.conclusion !== null && typeof json.conclusion !== "string") ||
          typeof json.run_attempt !== "number") throw new GhAmbiguousError("bad workflow run");
      return {
        id: runId, title: json.display_title, path: json.path, event: json.event, branch: json.head_branch,
        createdAt: json.created_at, status: json.status, conclusion: json.conclusion,
        attempt: json.run_attempt, actor: mapUser(json.actor),
      };
    },

    async fetchRaw(url, maxBytes) {
      // Only the one fixed Raw host, this repository, a full commit and the
      // fixed binary path — never a query, never a fragment, never anything else.
      if (!RAW_URL.test(url)) return { kind: "error" };
      let res: Response;
      try {
        res = await fetchImpl(url, {
          method: "GET",
          redirect: "manual",
          signal: timeoutSignal(REQUEST_TIMEOUT_MS),
          headers: { "User-Agent": USER_AGENT },
        });
      } catch {
        return { kind: "error" };
      }
      if (res.status >= 300 && res.status < 400) return { kind: "redirect" };
      if (res.status === 404) return { kind: "not-found" };
      if (res.status !== 200 || !res.body) return { kind: "error" };
      const declared = Number(res.headers.get("content-length"));
      if (Number.isFinite(declared) && declared > maxBytes) return { kind: "too-large" };
      // Read at most maxBytes + 1 so an unlabelled oversize body is caught.
      const reader = res.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxBytes) {
            await reader.cancel().catch(() => undefined);
            return { kind: "too-large" };
          }
          chunks.push(value);
        }
      } catch {
        return { kind: "error" };
      }
      const bytes = new Uint8Array(total);
      let offset = 0;
      for (const chunk of chunks) {
        bytes.set(chunk, offset);
        offset += chunk.byteLength;
      }
      return { kind: "ok", bytes };
    },
  };
}

/** The cap the service passes; exported so the tests name the same number. */
export const RAW_CAP = RAW_MAX_BYTES;
