// ── Synthetic fixtures for the "Ask for a change" tests ──────────────────────
//
// Nothing here is real: a fake Firestore with genuine optimistic-transaction
// semantics (a transaction whose reads changed under it is retried, exactly as
// the Admin SDK does), and a fake GitHub with the failure modes the service must
// survive — a POST whose answer is lost after the issue was created, a label whose
// answer is lost, a moved pull request, a forged comment. No network, no secret,
// no live id. This file is a test helper and is imported by tests only.

import {
  readBlockMuncherConfig,
  TRUSTED_RESULT_AUTHOR,
  BLOCK_MUNCHER_REPO,
  type BlockMuncherConfig,
} from "./config.js";
import { branchFor, previewUrlFor, rawUrlFor } from "./contract.js";
import {
  GhAmbiguousError,
  GhDefiniteError,
  type GhComment,
  type GhEvent,
  type GhIssue,
  type GhPull,
  type GhRun,
  type GitHubPort,
  type MarkerLookup,
  type RawResult,
} from "./githubPort.js";
import { hashCode, hashDevice, newMarker, sha256Hex } from "./ids.js";
import { grantPath, type GrantRecord } from "./records.js";
import type { Db, DocRef, DocSnap, Tx } from "./service.js";

// ── Configuration ───────────────────────────────────────────────────────────

export const TEST_CONFIG = readBlockMuncherConfig({
  BLOCK_MUNCHER_BOT_LOGIN: "bm-ask-bot",
  BLOCK_MUNCHER_BOT_ID: "777001",
  BLOCK_MUNCHER_WORKFLOW_FILE: "kid-request.yml",
  BLOCK_MUNCHER_BASE_BRANCH: "main",
  BLOCK_MUNCHER_BRANCH_TEMPLATE: "kid-request/issue-{issue}",
  BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "previews/{sha}/game.bin",
  BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/block-muncher/previews/pr-{pr}-{sha}/",
}) as BlockMuncherConfig;

// ── Fake Firestore ──────────────────────────────────────────────────────────

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export interface FakeDb extends Db {
  /** The stored document, or undefined. */
  peek(path: string): Record<string, unknown> | undefined;
  /** Write a document directly, as an operator would. */
  seed(path: string, data: Record<string, unknown>): void;
  /** Every path under a collection. */
  paths(collection: string): string[];
  /** How many times a transaction callback ran (retries included). */
  transactionRuns: number;
}

export function createFakeDb(): FakeDb {
  const store = new Map<string, { data: Record<string, unknown>; version: number }>();
  const refOf = (path: string): DocRef & { path: string } => ({
    path,
    async get(): Promise<DocSnap> {
      const e = store.get(path);
      return { exists: Boolean(e), data: () => (e ? clone(e.data) : undefined) };
    },
  });
  const db: FakeDb = {
    transactionRuns: 0,
    doc: (path) => refOf(path),
    peek: (path) => {
      const e = store.get(path);
      return e ? clone(e.data) : undefined;
    },
    seed: (path, data) => {
      const e = store.get(path);
      store.set(path, { data: clone(data), version: (e?.version ?? 0) + 1 });
    },
    paths: (collection) => [...store.keys()].filter((p) => p.startsWith(`${collection}/`)),
    async runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      for (let attempt = 0; attempt < 8; attempt += 1) {
        db.transactionRuns += 1;
        const reads = new Map<string, number>();
        const writes = new Map<string, Record<string, unknown>>();
        const tx: Tx = {
          async get(ref) {
            // A yield point, so two callers genuinely interleave.
            await Promise.resolve();
            const path = (ref as unknown as { path: string }).path;
            const e = store.get(path);
            reads.set(path, e?.version ?? 0);
            return { exists: Boolean(e), data: () => (e ? clone(e.data) : undefined) };
          },
          set(ref, data) {
            writes.set((ref as unknown as { path: string }).path, clone(data));
          },
        };
        const result = await fn(tx);
        let stale = false;
        for (const [path, version] of reads) {
          if ((store.get(path)?.version ?? 0) !== version) stale = true;
        }
        if (stale) continue;
        for (const [path, data] of writes) {
          store.set(path, { data, version: (store.get(path)?.version ?? 0) + 1 });
        }
        return result;
      }
      throw new Error("transaction kept aborting");
    },
  };
  return db;
}

// ── Grants, as an operator would write them ─────────────────────────────────

export interface GrantSeed {
  code: string;
  familyId: string;
  childId: string;
  expiresAtMs: number;
  denyTerms?: string[];
}

export function seedGrant(db: FakeDb, seed: GrantSeed): string {
  const grantId = hashCode(seed.code);
  const record: GrantRecord = {
    schema: 1,
    codeHash: grantId,
    familyId: seed.familyId,
    childId: seed.childId,
    expiresAtMs: seed.expiresAtMs,
    denyTerms: seed.denyTerms ?? [],
    revokedAtMs: null,
    deviceHash: null,
    redeemedAtMs: null,
  };
  db.seed(grantPath(grantId), { ...record });
  return grantId;
}

/** A browser's 64-hex device credential; `n` makes distinct ones. */
export const deviceCredential = (n: number): string => sha256Hex(`device-${n}`);
export { hashDevice };

// ── Fake GitHub ─────────────────────────────────────────────────────────────

export type WriteFailure = "none" | "definite" | "lost-after" | "lost-before";

export interface FakeGitHub extends GitHubPort {
  calls: Record<string, number>;
  issues: Map<number, GhIssue>;
  comments: Map<number, GhComment[]>;
  events: Map<number, GhEvent[]>;
  pulls: Map<number, GhPull>;
  raw: Map<string, Uint8Array>;
  runs: GhRun[];
  runsComplete: boolean;
  runsFail: boolean;
  /** How the NEXT createIssue behaves (reset to "none" after use). */
  createFailure: WriteFailure;
  labelFailure: WriteFailure;
  /** What a marker lookup answers: real search, or a forced answer. */
  lookup: "real" | "absent" | "unavailable";
  /** Make every read of an issue's events / comments fail. */
  eventsFail: boolean;
  rawOverride: RawResult | null;
}

export function createFakeGitHub(config: BlockMuncherConfig = TEST_CONFIG, now: () => number = Date.now): FakeGitHub {
  const fake: FakeGitHub = {
    calls: {},
    issues: new Map(),
    comments: new Map(),
    events: new Map(),
    pulls: new Map(),
    raw: new Map(),
    runs: [],
    runsComplete: true,
    runsFail: false,
    createFailure: "none",
    labelFailure: "none",
    lookup: "real",
    eventsFail: false,
    rawOverride: null,

    async createIssue(input) {
      fake.calls.createIssue = (fake.calls.createIssue ?? 0) + 1;
      const mode = fake.createFailure;
      fake.createFailure = "none";
      if (mode === "definite") throw new GhDefiniteError(422);
      if (mode === "lost-before") throw new GhAmbiguousError("no answer");
      const number = 100 + fake.issues.size + 1;
      const issue: GhIssue = {
        number,
        id: 9000 + number,
        state: "open",
        title: input.title,
        body: input.body,
        user: { login: config.botLogin, id: config.botId, type: "User" },
        labels: [],
        isPullRequest: false,
      };
      fake.issues.set(number, issue);
      if (mode === "lost-after") throw new GhAmbiguousError("answer lost");
      return structuredCloneIssue(issue);
    },

    async findBotIssueByMarker(marker): Promise<MarkerLookup> {
      fake.calls.find = (fake.calls.find ?? 0) + 1;
      if (fake.lookup === "unavailable") return { kind: "unavailable" };
      if (fake.lookup === "absent") return { kind: "absent" };
      for (const issue of fake.issues.values()) {
        if ((issue.body ?? "").includes(`Request: ${marker}`) && issue.user.login === config.botLogin) {
          return { kind: "found", issue: structuredCloneIssue(issue) };
        }
      }
      return { kind: "absent" };
    },

    async getIssue(n) {
      fake.calls.getIssue = (fake.calls.getIssue ?? 0) + 1;
      const issue = fake.issues.get(n);
      return issue ? structuredCloneIssue(issue) : null;
    },

    async addLabel(n, label) {
      fake.calls.addLabel = (fake.calls.addLabel ?? 0) + 1;
      const mode = fake.labelFailure;
      fake.labelFailure = "none";
      if (mode === "definite") throw new GhDefiniteError(403);
      if (mode === "lost-before") throw new GhAmbiguousError("no answer");
      const issue = fake.issues.get(n);
      if (!issue) throw new GhDefiniteError(404);
      if (!issue.labels.includes(label)) {
        issue.labels.push(label);
        const list = fake.events.get(n) ?? [];
        list.push({
          event: "labeled",
          label,
          actor: { login: config.botLogin, id: config.botId },
          createdAt: new Date(now()).toISOString(),
        });
        fake.events.set(n, list);
      }
      if (mode === "lost-after") throw new GhAmbiguousError("answer lost");
    },

    async listIssueEvents(n) {
      fake.calls.events = (fake.calls.events ?? 0) + 1;
      return fake.eventsFail ? null : [...(fake.events.get(n) ?? [])];
    },

    async listIssueComments(n) {
      fake.calls.comments = (fake.calls.comments ?? 0) + 1;
      return fake.eventsFail ? null : [...(fake.comments.get(n) ?? [])];
    },

    async getPull(n) {
      fake.calls.getPull = (fake.calls.getPull ?? 0) + 1;
      const pull = fake.pulls.get(n);
      return pull ? { ...pull } : null;
    },

    async listWorkflowRuns() {
      fake.calls.runs = (fake.calls.runs ?? 0) + 1;
      if (fake.runsFail) throw new GhAmbiguousError("runs down");
      return { complete: fake.runsComplete, runs: [...fake.runs] };
    },

    async fetchRaw(url) {
      fake.calls.raw = (fake.calls.raw ?? 0) + 1;
      if (fake.rawOverride) return fake.rawOverride;
      const bytes = fake.raw.get(url);
      return bytes ? { kind: "ok", bytes } : { kind: "not-found" };
    },
  };
  return fake;
}

const structuredCloneIssue = (i: GhIssue): GhIssue => ({ ...i, labels: [...i.labels], user: { ...i.user } });

// ── Publishing a result the way the workflow would ──────────────────────────

export const botUser = { ...TRUSTED_RESULT_AUTHOR, type: "Bot" } as const;

export interface PublishInput {
  issue: number;
  pr: number;
  commit: string;
  bytes?: Uint8Array;
  /** Override pieces to build a forged or mismatched result. */
  digest?: string;
  author?: { login: string; id: number; type: string };
  edited?: boolean;
  headSha?: string;
  headRef?: string;
  headRepo?: string | null;
  baseRef?: string;
  prState?: "open" | "closed";
  skipPull?: boolean;
}

export const commitOf = (n: number): string => sha256Hex(`commit-${n}`).slice(0, 40);

export function resultBody(i: { issue: number; pr: number; commit: string; sha256: string }): string {
  return [
    "<!-- block-muncher-kid-request-result v1 -->",
    `Preview ready for issue #${i.issue}.`,
    `Pull request: #${i.pr}`,
    `Commit: ${i.commit}`,
    `SHA-256: ${i.sha256}`,
  ].join("\n");
}

/** Put a result, its pull request and its binary where the verifier looks. */
export function publishResult(gh: FakeGitHub, input: PublishInput, config: BlockMuncherConfig = TEST_CONFIG): string {
  const bytes = input.bytes ?? new TextEncoder().encode(`game-binary-${input.commit}`);
  const sha256 = input.digest ?? sha256Hex(bytes);
  const parsed = { issue: input.issue, pr: input.pr, commit: input.commit, sha256 };
  const author = input.author ?? botUser;
  const created = "2026-11-21T10:00:00Z";
  const list = gh.comments.get(input.issue) ?? [];
  list.push({
    id: 5000 + list.length,
    user: { ...author },
    body: resultBody(parsed),
    createdAt: created,
    updatedAt: input.edited ? "2026-11-21T10:05:00Z" : created,
  });
  gh.comments.set(input.issue, list);
  if (!input.skipPull) {
    gh.pulls.set(input.pr, {
      number: input.pr,
      state: input.prState ?? "open",
      merged: false,
      headSha: input.headSha ?? input.commit,
      headRef: input.headRef ?? branchFor(config, input.issue),
      headRepo: input.headRepo === undefined ? BLOCK_MUNCHER_REPO : input.headRepo,
      baseRef: input.baseRef ?? config.baseBranch,
      baseRepo: BLOCK_MUNCHER_REPO,
    });
  }
  gh.raw.set(rawUrlFor(config, parsed), bytes);
  return previewUrlFor(config, parsed);
}

export { newMarker };
