// ── "Ask for a change": the gateway and its state machine ────────────────────
//
// One entry point, `handleAsk`, behind the callable. For EVERY operation it
// confirms, in order: the feature is configured; the caller is a signed-in
// Firebase email user (done by the callable wrapper); the grant exists, belongs
// to that family, has not expired or been revoked; and the browser's device
// credential hashes to the one the grant was bound to. The owner (family +
// child) and the id namespace come out of the GRANT — nothing the browser says
// about who it is is believed.
//
// ── Side effects are never inside a transaction ─────────────────────────────
// A Firestore transaction callback may run more than once, so every callback
// here only reads and writes documents. A GitHub call happens strictly between
// two transactions: one that RESERVES the right to make it (a compare-and-set on
// the record's phase, so under concurrence exactly one caller wins) and one that
// RECORDS what happened.
//
// ── The ambiguity rule ──────────────────────────────────────────────────────
// A POST whose answer is lost may or may not have created the issue. The service
// never posts twice to find out: it looks for its own opaque marker on an issue
// the bot filed, and if that lookup finds nothing — or cannot be read — the
// record stays "checking" and fails closed. The same goes for the one label.
// Only an operation GitHub clearly refused, or one proven absent, may be retried.

import {
  ASK_MESSAGES,
  ASK_STATE_LINES,
  ORIGINAL_MAX,
  checkPublicLine,
  normalizeDenyTerms,
  type AskErrorCode,
  type AskResponse,
  type AskStateLine,
  type AskUiState,
  type AskView,
  type PublicTextProblem,
} from "../shared/blockMuncherAskText.js";
import {
  KID_REQUEST_LABEL,
  LEASE_MS,
  LOOKUP_SLACK_MS,
  BUILD_WAIT_MS,
  POLL_MIN_MS,
  PUBLIC_BUILD_START_CAP,
  ROLLING_WEEK_MS,
  WEEKLY_ADMISSIONS,
  type BlockMuncherConfig,
} from "./config.js";
import { buildIssueContent, issueMatches, issueWebUrl, type IssueContent } from "./contract.js";
import { GhDefiniteError, type GhIssue, type GitHubPort } from "./githubPort.js";
import {
  CODE_PATTERN,
  HEX64,
  REQUEST_ID_PATTERN,
  hashCode,
  hashDevice,
  ownerIdFor,
  safeEqualHex,
} from "./ids.js";
import {
  ACTIVE_PHASES,
  Phase,
  REPLACEABLE_PHASES,
  freshOwner,
  freshRequest,
  grantPath,
  ownerPath,
  parseGrantRecord,
  parseOwnerRecord,
  parseRequestRecord,
  requestPath,
  type Identity,
  type Lines,
  type OwnerRecord,
  type RequestRecord,
} from "./records.js";
import { verifyReady } from "./verifyReady.js";

// ── The narrow slice of Firestore this uses ─────────────────────────────────
// Structural, so the Admin SDK satisfies it and a test hands in a fake with real
// transaction semantics.

export interface DocSnap {
  exists: boolean;
  data(): unknown;
}
export interface DocRef {
  get(): Promise<DocSnap>;
}
export interface Tx {
  get(ref: DocRef): Promise<DocSnap>;
  set(ref: DocRef, data: Record<string, unknown>): unknown;
}
export interface Db {
  doc(path: string): DocRef;
  runTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}

export interface Deps {
  db: Db;
  gh: GitHubPort | null;
  config: BlockMuncherConfig | null;
  now: () => number;
  /** A fresh opaque correlation marker. Injected so tests are deterministic. */
  newMarker: () => string;
}

// ── What goes back to the browser ───────────────────────────────────────────

// The wire types live in the shared module so the tablet and the function read
// the same definition.
export type { AskResponse, AskView };

const fail = (
  code: AskErrorCode,
  extra: { problems?: { want?: PublicTextProblem; how?: PublicTextProblem }; view?: AskView | null } = {},
): AskResponse => ({ ok: false, code, message: ASK_MESSAGES[code], ...extra });

// ── Requests ────────────────────────────────────────────────────────────────

type Parsed =
  | { action: "redeem"; code: string; childId: string; deviceCredential: string }
  | { action: "load"; grantId: string; deviceCredential: string }
  | { action: "save"; grantId: string; deviceCredential: string; requestId: string; originals: Lines }
  | {
      action: "submit";
      grantId: string;
      deviceCredential: string;
      requestId: string;
      originals: Lines;
      publicWant: unknown;
      publicHow: unknown;
    }
  | { action: "status" | "retry"; grantId: string; deviceCredential: string; requestId: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The child's own words: control characters out, trimmed, capped. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;
function cleanOriginal(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const text = v.replace(CONTROL, "").trim();
  return text.length > ORIGINAL_MAX ? null : text;
}

function parseRequest(data: unknown): Parsed | null {
  if (!isRecord(data) || typeof data.action !== "string") return null;
  const device = data.deviceCredential;
  if (typeof device !== "string" || !HEX64.test(device)) return null;

  if (data.action === "redeem") {
    const { code, childId } = data;
    if (typeof code !== "string" || !CODE_PATTERN.test(code)) return null;
    if (typeof childId !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(childId)) return null;
    return { action: "redeem", code, childId, deviceCredential: device };
  }

  const grantId = data.grantId;
  if (typeof grantId !== "string" || !HEX64.test(grantId)) return null;
  if (data.action === "load") return { action: "load", grantId, deviceCredential: device };

  const requestId = data.requestId;
  if (typeof requestId !== "string" || !REQUEST_ID_PATTERN.test(requestId)) return null;
  if (data.action === "status" || data.action === "retry") {
    return { action: data.action, grantId, deviceCredential: device, requestId };
  }
  if (data.action === "save" || data.action === "submit") {
    const want = cleanOriginal(data.want);
    const how = cleanOriginal(data.how);
    if (want === null || how === null) return null;
    if (data.action === "save") {
      if (want.length === 0 && how.length === 0) return null;
      return { action: "save", grantId, deviceCredential: device, requestId, originals: { want, how } };
    }
    return {
      action: "submit",
      grantId,
      deviceCredential: device,
      requestId,
      originals: { want, how },
      publicWant: data.publicWant,
      publicHow: data.publicHow,
    };
  }
  return null;
}

// ── Authorisation: every operation, same scope ──────────────────────────────

interface Scope {
  familyId: string;
  childId: string;
  ownerId: string;
  denyTerms: string[];
}

async function authorize(
  deps: Deps,
  uid: string,
  grantId: string,
  deviceCredential: string,
): Promise<Scope | null> {
  const snap = await deps.db.doc(grantPath(grantId)).get();
  if (!snap.exists) return null;
  const grant = parseGrantRecord(snap.data(), grantId);
  if (!grant) return null;
  const now = deps.now();
  if (grant.revokedAtMs !== null || grant.expiresAtMs <= now) return null;
  if (grant.familyId !== uid) return null;
  if (!safeEqualHex(grant.deviceHash, hashDevice(deviceCredential))) return null;
  return {
    familyId: grant.familyId,
    childId: grant.childId,
    ownerId: ownerIdFor(grant.familyId, grant.childId),
    denyTerms: normalizeDenyTerms(grant.denyTerms),
  };
}

/** One-use redemption: the same device may repeat it; no other may follow. */
async function redeem(
  deps: Deps,
  uid: string,
  req: Extract<Parsed, { action: "redeem" }>,
): Promise<AskResponse> {
  const grantId = hashCode(req.code);
  const ref = deps.db.doc(grantPath(grantId));
  const deviceHash = hashDevice(req.deviceCredential);
  const outcome = await deps.db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) return "denied" as const;
    const grant = parseGrantRecord(snap.data(), grantId);
    if (!grant) return "denied" as const;
    const now = deps.now();
    if (grant.revokedAtMs !== null || grant.expiresAtMs <= now) return "denied" as const;
    if (grant.familyId !== uid || grant.childId !== req.childId) return "denied" as const;
    if (grant.deviceHash === null) {
      tx.set(ref, { ...grant, deviceHash, redeemedAtMs: now });
      return "ok" as const;
    }
    return safeEqualHex(grant.deviceHash, deviceHash) ? ("ok" as const) : ("denied" as const);
  });
  return outcome === "ok"
    ? { ok: true, view: null, enrollment: { grantId, childId: req.childId } }
    : fail("denied");
}

// ── Views ───────────────────────────────────────────────────────────────────

const iso = (ms: number): string => new Date(ms).toISOString();

function stateOf(rec: RequestRecord): { state: AskUiState; line: AskStateLine; canSend: boolean } {
  switch (rec.phase) {
    case Phase.Draft:
      return { state: "saved", line: "saved", canSend: false };
    case Phase.Confirmed:
      return { state: "waiting", line: "waiting", canSend: true };
    case Phase.Held:
      return { state: "held", line: "held", canSend: true };
    case Phase.CreateFailed:
      return { state: "failed", line: "failed", canSend: true };
    case Phase.CreatingIssue:
      return rec.createAmbiguousAtMs !== null
        ? { state: "sending", line: "checking", canSend: true }
        : { state: "sending", line: "sending", canSend: false };
    case Phase.IssueBound:
      return { state: "sending", line: "sending", canSend: false };
    case Phase.Labeling:
      return { state: "sending", line: "sending", canSend: false };
    case Phase.Building:
      return { state: "building", line: "building", canSend: false };
    case Phase.BuildHeld:
      return { state: "sent-held", line: "sent-held", canSend: true };
    case Phase.NeedsBuild:
      return { state: "sent-failed", line: "sent-failed", canSend: false };
    case Phase.Ready:
      return { state: "ready", line: "ready", canSend: false };
  }
}

export function toView(rec: RequestRecord): AskView {
  const { state, line, canSend } = stateOf(rec);
  return {
    requestId: rec.requestId,
    childId: rec.childId,
    state,
    line: ASK_STATE_LINES[line],
    canSend,
    originals: rec.originals,
    publicLines: rec.confirmed ? { want: rec.confirmed.want, how: rec.confirmed.how } : null,
    issueUrl: rec.issue ? issueWebUrl(rec.issue.number) : null,
    previewUrl: rec.phase === Phase.Ready && rec.result ? rec.result.previewUrl : null,
  };
}

// ── Record access ───────────────────────────────────────────────────────────

const identityOf = (scope: Scope, requestId: string): Identity => ({
  ownerId: scope.ownerId,
  familyId: scope.familyId,
  childId: scope.childId,
  requestId,
});

async function readRecord(deps: Deps, scope: Scope, requestId: string): Promise<RequestRecord | null> {
  const snap = await deps.db.doc(requestPath(scope.ownerId, requestId)).get();
  return snap.exists ? parseRequestRecord(snap.data(), identityOf(scope, requestId)) : null;
}

const toDoc = (rec: RequestRecord): Record<string, unknown> => ({ ...rec });

/**
 * Compare-and-set one record: if it is still in one of `from`, apply `patch` and
 * report that THIS caller won. Used for every transition, so two callers racing
 * for the same step cannot both take it.
 */
async function cas(
  deps: Deps,
  scope: Scope,
  requestId: string,
  from: readonly string[],
  patch: (rec: RequestRecord) => Partial<RequestRecord>,
  options: { requireCurrent?: boolean } = {},
): Promise<{ won: boolean; rec: RequestRecord | null }> {
  const ref = deps.db.doc(requestPath(scope.ownerId, requestId));
  const ownerRef = deps.db.doc(ownerPath(scope.ownerId));
  return deps.db.runTransaction(async (tx) => {
    const owner = options.requireCurrent ? await tx.get(ownerRef) : null;
    const snap = await tx.get(ref);
    const rec = snap.exists ? parseRequestRecord(snap.data(), identityOf(scope, requestId)) : null;
    if (!rec || !from.includes(rec.phase)) return { won: false, rec };
    if (owner) {
      const parsed = owner.exists
        ? parseOwnerRecord(owner.data(), { familyId: scope.familyId, childId: scope.childId })
        : null;
      if (!parsed || parsed.currentRequestId !== requestId) return { won: false, rec };
    }
    const next: RequestRecord = {
      ...rec,
      ...patch(rec),
      version: rec.version + 1,
      updatedAtMs: deps.now(),
    };
    tx.set(ref, toDoc(next));
    return { won: true, rec: next };
  });
}

// ── Public capacity ─────────────────────────────────────────────────────────

type Capacity = "ok" | "full" | "unavailable";
const PENDING_RUN = new Set(["queued", "pending", "waiting", "requested"]);

/**
 * Does the public build have room for ONE more start? It must be provable:
 * the run list must be complete, fewer than the weekly cap, and nothing pending
 * that a new start would replace. Anything unreadable is `unavailable`.
 */
async function capacity(deps: Deps): Promise<Capacity> {
  if (!deps.gh) return "unavailable";
  try {
    const { complete, runs } = await deps.gh.listWorkflowRuns(iso(deps.now() - ROLLING_WEEK_MS));
    if (!complete) return "unavailable";
    if (runs.length >= PUBLIC_BUILD_START_CAP) return "full";
    if (runs.some((r) => PENDING_RUN.has(r.status))) return "full";
    return "ok";
  } catch {
    return "unavailable";
  }
}

// ── Filing ──────────────────────────────────────────────────────────────────

const contentOf = (rec: RequestRecord): IssueContent | null =>
  rec.confirmed
    ? buildIssueContent({
        publicWant: rec.confirmed.want,
        publicHow: rec.confirmed.how,
        marker: rec.confirmed.marker,
      })
    : null;

const isBot = (user: { login: string; id: number }, cfg: BlockMuncherConfig): boolean =>
  user.login.toLowerCase() === cfg.botLogin.toLowerCase() && user.id === cfg.botId;

/** Is this exactly the issue we would have filed, by exactly the bot? */
function isOurIssue(issue: GhIssue, content: IssueContent, cfg: BlockMuncherConfig): boolean {
  return (
    !issue.isPullRequest &&
    Number.isSafeInteger(issue.number) &&
    issue.number > 0 &&
    isBot(issue.user, cfg) &&
    issueMatches(issue, content)
  );
}

/** The latest copy of a record, or the one we had if it vanished. */
async function latest(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  return (await readRecord(deps, scope, rec.requestId)) ?? rec;
}

async function bindIssue(
  deps: Deps,
  scope: Scope,
  rec: RequestRecord,
  issue: GhIssue,
  content: IssueContent,
): Promise<RequestRecord> {
  const cfg = deps.config as BlockMuncherConfig;
  if (!isOurIssue(issue, content, cfg)) {
    // An issue exists but is not provably ours: keep what was seen, call it a
    // sent idea that will not build, and never post again.
    const out = await cas(deps, scope, rec.requestId, [Phase.CreatingIssue], () => ({
      phase: Phase.NeedsBuild,
      failureReason: "create-unverified",
    }));
    return out.rec ?? rec;
  }
  const out = await cas(deps, scope, rec.requestId, [Phase.CreatingIssue], () => ({
    phase: Phase.IssueBound,
    issue: { number: issue.number, id: issue.id },
    createAmbiguousAtMs: null,
  }));
  return out.rec ?? (await latest(deps, scope, rec));
}

/** Make the ONE POST. Called only by the caller that won the reservation. */
async function postIssue(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  const content = contentOf(rec);
  const gh = deps.gh as GitHubPort;
  if (!content) return rec;
  let issue: GhIssue;
  try {
    issue = await gh.createIssue(content);
  } catch (err) {
    if (err instanceof GhDefiniteError) {
      // GitHub answered and refused: nothing exists, so a retry is legitimate.
      const out = await cas(deps, scope, rec.requestId, [Phase.CreatingIssue], () => ({
        phase: Phase.CreateFailed,
        failureReason: "github-rejected",
      }));
      return out.rec ?? (await latest(deps, scope, rec));
    }
    // No answer. It MAY exist. Stay reserved; only a marker lookup can say.
    const out = await cas(deps, scope, rec.requestId, [Phase.CreatingIssue], () => ({
      createAmbiguousAtMs: deps.now(),
    }));
    return out.rec ?? (await latest(deps, scope, rec));
  }
  return bindIssue(deps, scope, rec, issue, content);
}

/**
 * A reserved filing with no recorded outcome: find our own issue by marker.
 * Finding nothing — or failing to look — changes nothing and posts nothing.
 */
async function reconcileCreate(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  const now = deps.now();
  const started = rec.createStartedAtMs ?? 0;
  if (now - started < LEASE_MS) return rec; // another caller may still be posting
  if (rec.lastPolledAtMs !== null && now - rec.lastPolledAtMs < POLL_MIN_MS) return rec;
  const content = contentOf(rec);
  if (!content || !rec.confirmed) return rec;
  const touched = await cas(deps, scope, rec.requestId, [Phase.CreatingIssue], () => ({
    lastPolledAtMs: now,
    createAmbiguousAtMs: rec.createAmbiguousAtMs ?? now,
  }));
  if (!touched.won || !touched.rec) return await latest(deps, scope, rec);
  const gh = deps.gh as GitHubPort;
  let lookup;
  try {
    lookup = await gh.findBotIssueByMarker(rec.confirmed.marker, iso(started - LOOKUP_SLACK_MS));
  } catch {
    return touched.rec;
  }
  if (lookup.kind !== "found") return touched.rec; // absent or unreadable: fail closed
  return bindIssue(deps, scope, touched.rec, lookup.issue, content);
}

// ── The one label ───────────────────────────────────────────────────────────

type LabelState = "landed" | "absent" | "unknown";

/** Is the label on the issue now, or was it ever put there by the bot? */
async function labelState(deps: Deps, rec: RequestRecord): Promise<LabelState> {
  if (!rec.issue) return "unknown";
  const cfg = deps.config as BlockMuncherConfig;
  const gh = deps.gh as GitHubPort;
  try {
    const issue = await gh.getIssue(rec.issue.number);
    if (!issue || !isBot(issue.user, cfg)) return "unknown";
    if (issue.labels.includes(KID_REQUEST_LABEL)) return "landed";
    const events = await gh.listIssueEvents(rec.issue.number);
    if (events === null) return "unknown";
    const applied = events.some(
      (e) =>
        e.event === "labeled" &&
        e.label === KID_REQUEST_LABEL &&
        e.actor !== null &&
        isBot(e.actor, cfg),
    );
    return applied ? "landed" : "absent";
  } catch {
    return "unknown";
  }
}

async function markBuilding(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  const out = await cas(
    deps,
    scope,
    rec.requestId,
    [Phase.IssueBound, Phase.Labeling, Phase.BuildHeld],
    () => ({ phase: Phase.Building, labeledAtMs: deps.now(), holdReason: null, lastPolledAtMs: null }),
  );
  return out.rec ?? (await latest(deps, scope, rec));
}

async function holdBuild(
  deps: Deps,
  scope: Scope,
  rec: RequestRecord,
  reason: string,
): Promise<RequestRecord> {
  const out = await cas(
    deps,
    scope,
    rec.requestId,
    [Phase.IssueBound, Phase.Labeling, Phase.BuildHeld],
    () => ({ phase: Phase.BuildHeld, holdReason: reason }),
  );
  return out.rec ?? (await latest(deps, scope, rec));
}

/** Apply the label ONCE, after proving the public build has room. */
async function startLabel(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  if (!rec.issue) return rec;
  const room = await capacity(deps);
  if (room !== "ok") return holdBuild(deps, scope, rec, room === "full" ? "capacity" : "unavailable");

  const reserved = await cas(
    deps,
    scope,
    rec.requestId,
    [Phase.IssueBound, Phase.BuildHeld],
    (r) => ({
      phase: Phase.Labeling,
      labelAttempts: r.labelAttempts + 1,
      labelStartedAtMs: deps.now(),
      holdReason: null,
    }),
  );
  if (!reserved.won || !reserved.rec) return await latest(deps, scope, rec);

  const gh = deps.gh as GitHubPort;
  try {
    await gh.addLabel(reserved.rec.issue?.number ?? rec.issue.number, KID_REQUEST_LABEL);
  } catch (err) {
    if (err instanceof GhDefiniteError) {
      return holdBuild(deps, scope, reserved.rec, "label-rejected");
    }
    return reserved.rec; // lost answer: stays `labeling` until reconciled
  }
  return markBuilding(deps, scope, reserved.rec);
}

/** A label operation with no recorded outcome: read the issue and its history. */
async function reconcileLabel(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  if (deps.now() - (rec.labelStartedAtMs ?? 0) < LEASE_MS) return rec;
  const state = await labelState(deps, rec);
  if (state === "landed") return markBuilding(deps, scope, rec);
  if (state === "absent") return holdBuild(deps, scope, rec, "label-unsent");
  return rec;
}

// ── Waiting for the result ──────────────────────────────────────────────────

async function poll(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  if (!rec.issue) return rec;
  const now = deps.now();
  if (rec.lastPolledAtMs !== null && now - rec.lastPolledAtMs < POLL_MIN_MS) return rec;
  const touched = await cas(deps, scope, rec.requestId, [Phase.Building], () => ({ lastPolledAtMs: now }));
  if (!touched.won || !touched.rec) return await latest(deps, scope, rec);

  const cfg = deps.config as BlockMuncherConfig;
  const gh = deps.gh as GitHubPort;
  const verdict = await verifyReady(gh, cfg, rec.issue.number);
  if (verdict.kind === "ready") {
    const out = await cas(deps, scope, rec.requestId, [Phase.Building], () => ({
      phase: Phase.Ready,
      result: verdict.result,
    }));
    return out.rec ?? (await latest(deps, scope, rec));
  }
  if (verdict.kind === "rejected") {
    const out = await cas(deps, scope, rec.requestId, [Phase.Building], () => ({
      phase: Phase.NeedsBuild,
      failureReason: `rejected:${verdict.reason}`,
    }));
    return out.rec ?? (await latest(deps, scope, rec));
  }
  if (verdict.kind === "unavailable") return touched.rec;

  // Pending: nothing yet. Is it still worth waiting?
  let reason: string | null = null;
  try {
    const issue = await gh.getIssue(rec.issue.number);
    if (issue === null || !isBot(issue.user, cfg)) reason = "issue-changed";
    else if (issue.state === "closed") reason = "closed";
  } catch {
    // Could not look: keep waiting.
  }
  if (reason === null && now - (rec.labeledAtMs ?? now) > BUILD_WAIT_MS) reason = "timeout";
  if (reason === null) return touched.rec;
  const out = await cas(deps, scope, rec.requestId, [Phase.Building], () => ({
    phase: Phase.NeedsBuild,
    failureReason: reason,
  }));
  return out.rec ?? (await latest(deps, scope, rec));
}

// ── Sending ─────────────────────────────────────────────────────────────────

/** From an explicit send: prove room, reserve once, post once, then label once. */
async function send(deps: Deps, scope: Scope, rec: RequestRecord): Promise<RequestRecord> {
  const room = await capacity(deps);
  if (room !== "ok") {
    const out = await cas(
      deps,
      scope,
      rec.requestId,
      [Phase.Confirmed, Phase.Held, Phase.CreateFailed],
      () => ({ phase: Phase.Held, holdReason: room === "full" ? "capacity" : "unavailable" }),
    );
    return out.rec ?? (await latest(deps, scope, rec));
  }
  const reserved = await cas(
    deps,
    scope,
    rec.requestId,
    [Phase.Confirmed, Phase.Held, Phase.CreateFailed],
    (r) => ({
      phase: Phase.CreatingIssue,
      createAttempts: r.createAttempts + 1,
      createStartedAtMs: deps.now(),
      createAmbiguousAtMs: null,
      holdReason: null,
      failureReason: null,
      lastPolledAtMs: null,
    }),
    { requireCurrent: true },
  );
  // Lost the race (or no longer the owner's current idea): somebody else posts.
  if (!reserved.won || !reserved.rec) return await latest(deps, scope, rec);

  let next = await postIssue(deps, scope, reserved.rec);
  if (next.phase === Phase.IssueBound) next = await startLabel(deps, scope, next);
  return next;
}

/**
 * Move one record as far as it may go. `explicit` is a child's own tap
 * (Send / Try again): only an explicit call may start a side effect that has not
 * started; a plain status read only finishes or reconciles what already began.
 */
async function drive(
  deps: Deps,
  scope: Scope,
  rec: RequestRecord,
  explicit: boolean,
): Promise<RequestRecord> {
  switch (rec.phase) {
    case Phase.Confirmed:
    case Phase.Held:
    case Phase.CreateFailed:
      return explicit ? send(deps, scope, rec) : rec;
    case Phase.CreatingIssue: {
      const found = await reconcileCreate(deps, scope, rec);
      // A recovered issue carries straight on to its one label.
      return found.phase === Phase.IssueBound ? startLabel(deps, scope, found) : found;
    }
    case Phase.IssueBound:
      return startLabel(deps, scope, rec);
    case Phase.Labeling:
      return reconcileLabel(deps, scope, rec);
    case Phase.BuildHeld: {
      if (!explicit) return rec;
      const state = await labelState(deps, rec);
      if (state === "landed") return markBuilding(deps, scope, rec);
      if (state === "unknown") return rec;
      return startLabel(deps, scope, rec);
    }
    case Phase.Building:
      return poll(deps, scope, rec);
    default:
      return rec;
  }
}

// ── Operations ──────────────────────────────────────────────────────────────

type Gate =
  | { kind: "ok"; rec: RequestRecord }
  | { kind: "busy"; rec: RequestRecord | null }
  | { kind: "denied" };

/** Shared by save and submit: this request, made current if the owner may switch. */
async function openRequest(
  deps: Deps,
  scope: Scope,
  requestId: string,
  apply: (rec: RequestRecord, owner: OwnerRecord, now: number) => { rec: RequestRecord; owner: OwnerRecord } | "conflict" | "quota",
): Promise<Gate | { kind: "conflict" } | { kind: "quota" }> {
  const id = identityOf(scope, requestId);
  const recRef = deps.db.doc(requestPath(scope.ownerId, requestId));
  const ownerRef = deps.db.doc(ownerPath(scope.ownerId));
  return deps.db.runTransaction(async (tx) => {
    const now = deps.now();
    const ownerSnap = await tx.get(ownerRef);
    let owner: OwnerRecord;
    if (ownerSnap.exists) {
      const parsed = parseOwnerRecord(ownerSnap.data(), scope);
      if (!parsed) return { kind: "denied" as const };
      owner = parsed;
    } else {
      owner = freshOwner(scope.familyId, scope.childId);
    }
    const recSnap = await tx.get(recRef);
    let rec: RequestRecord;
    if (recSnap.exists) {
      const parsed = parseRequestRecord(recSnap.data(), id);
      if (!parsed) return { kind: "denied" as const };
      rec = parsed;
    } else {
      rec = freshRequest(id, now);
    }
    // The owner may hold ONE idea in flight. Starting (or re-opening) this one
    // is allowed only if the one they currently hold may be walked away from.
    if (owner.currentRequestId !== null && owner.currentRequestId !== requestId) {
      const curSnap = await tx.get(deps.db.doc(requestPath(scope.ownerId, owner.currentRequestId)));
      const cur = curSnap.exists
        ? parseRequestRecord(curSnap.data(), identityOf(scope, owner.currentRequestId))
        : null;
      if (cur && !REPLACEABLE_PHASES.has(cur.phase)) return { kind: "busy" as const, rec: cur };
    }
    const applied = apply(rec, owner, now);
    if (applied === "conflict") return { kind: "conflict" as const };
    if (applied === "quota") return { kind: "quota" as const };
    const nextRec = { ...applied.rec, version: rec.version + 1, updatedAtMs: now };
    const nextOwner = { ...applied.owner, currentRequestId: requestId };
    tx.set(recRef, toDoc(nextRec));
    tx.set(ownerRef, { ...nextOwner });
    return { kind: "ok" as const, rec: nextRec };
  });
}

async function opSave(
  deps: Deps,
  scope: Scope,
  req: Extract<Parsed, { action: "save" }>,
): Promise<AskResponse> {
  const out = await openRequest(deps, scope, req.requestId, (rec, owner) => {
    // Once the public lines are confirmed the originals are history: keep them.
    if (rec.phase !== Phase.Draft) return { rec, owner };
    return { rec: { ...rec, originals: req.originals }, owner };
  });
  if (out.kind === "denied") return fail("denied");
  if (out.kind === "busy") return fail("busy", { view: out.rec ? toView(out.rec) : null });
  if (out.kind === "conflict" || out.kind === "quota") return fail("unavailable");
  return { ok: true, view: toView(out.rec) };
}

async function opSubmit(
  deps: Deps,
  scope: Scope,
  req: Extract<Parsed, { action: "submit" }>,
): Promise<AskResponse> {
  // The server decides what may be public. The tablet already checked; it is
  // never the authority.
  const want = checkPublicLine(req.publicWant, scope.denyTerms);
  const how = checkPublicLine(req.publicHow, scope.denyTerms);
  if (!want.ok || !how.ok) {
    return fail("bad-request", {
      problems: {
        ...(want.ok ? {} : { want: want.problem }),
        ...(how.ok ? {} : { how: how.problem }),
      },
    });
  }
  if (req.originals.want.length === 0 || req.originals.how.length === 0) return fail("bad-request");

  const out = await openRequest(deps, scope, req.requestId, (rec, owner, now) => {
    if (rec.confirmed) {
      // Already confirmed: the SAME words are a harmless repeat; different words
      // never replace what was confirmed.
      return rec.confirmed.want === want.text && rec.confirmed.how === how.text ? { rec, owner } : "conflict";
    }
    const admits = owner.admits.filter((t) => now - t < ROLLING_WEEK_MS);
    if (admits.length >= WEEKLY_ADMISSIONS) return "quota";
    return {
      rec: {
        ...rec,
        phase: Phase.Confirmed,
        originals: rec.originals ?? req.originals,
        confirmed: { want: want.text, how: how.text, marker: deps.newMarker(), confirmedAtMs: now },
      },
      owner: { ...owner, admits: [...admits, now] },
    };
  });
  if (out.kind === "denied") return fail("denied");
  if (out.kind === "busy") return fail("busy", { view: out.rec ? toView(out.rec) : null });
  if (out.kind === "conflict") return fail("conflict");
  if (out.kind === "quota") return fail("quota");

  const rec = await drive(deps, scope, out.rec, true);
  return { ok: true, view: toView(rec) };
}

async function opLookup(
  deps: Deps,
  scope: Scope,
  requestId: string | null,
  explicit: boolean,
): Promise<AskResponse> {
  let id = requestId;
  if (id === null) {
    const ownerSnap = await deps.db.doc(ownerPath(scope.ownerId)).get();
    const owner = ownerSnap.exists ? parseOwnerRecord(ownerSnap.data(), scope) : null;
    id = owner?.currentRequestId ?? null;
    if (id === null) return { ok: true, view: null };
  }
  const rec = await readRecord(deps, scope, id);
  if (!rec) return requestId === null ? { ok: true, view: null } : fail("not-found");
  if (explicit && rec.phase === Phase.Draft) return fail("bad-request", { view: toView(rec) });
  const next = await drive(deps, scope, rec, explicit);
  return { ok: true, view: toView(next) };
}

/** Is this phase one that counts against the single in-flight idea? */
export const isActivePhase = (phase: string): boolean => ACTIVE_PHASES.has(phase as never);

// ── The entry point ─────────────────────────────────────────────────────────

export async function handleAsk(deps: Deps, uid: string, data: unknown): Promise<AskResponse> {
  if (!deps.config || !deps.gh) return fail("disabled");
  const req = parseRequest(data);
  if (!req) return fail("bad-request");
  try {
    if (req.action === "redeem") return await redeem(deps, uid, req);
    const scope = await authorize(deps, uid, req.grantId, req.deviceCredential);
    if (!scope) return fail("denied");
    switch (req.action) {
      case "load":
        return await opLookup(deps, scope, null, false);
      case "save":
        return await opSave(deps, scope, req);
      case "submit":
        return await opSubmit(deps, scope, req);
      case "status":
        return await opLookup(deps, scope, req.requestId, false);
      case "retry":
        return await opLookup(deps, scope, req.requestId, true);
    }
  } catch (err) {
    // Fixed words only: the cause may carry a provider payload or private text.
    console.error("[blockMuncherAsk] operation failed:", err instanceof Error ? err.name : "error");
    return fail("unavailable");
  }
}
