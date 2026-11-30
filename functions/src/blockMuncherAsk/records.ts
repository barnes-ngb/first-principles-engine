// ── The private records behind "Ask for a change" ────────────────────────────
//
// Three top-level collections, none of them reachable from a browser: the
// project's `firestore.rules` ends in a global deny, so a top-level collection
// that is not named there is Admin-only. This file adds NO rule, index or
// migration — that default IS the access control, and it is asserted by a test
// that reads the rules file.
//
//   blockMuncherAskGrants/{codeHash}     operator-provisioned enrolment
//   blockMuncherAskOwners/{ownerId}      per-owner pointer + weekly admissions
//   blockMuncherAskRequests/{ownerId}_{requestId}   one idea
//
// `ownerId` is derived on the server from the grant's family and child, so a
// request id a browser invents can only ever name a document inside its OWN
// namespace — another owner's id is simply a different document.

import { buildPreviewUrl } from "../shared/blockMuncherAskText.js";
import { MARKER_PATTERN, REQUEST_ID_PATTERN } from "./ids.js";

export const GRANTS = "blockMuncherAskGrants";
export const OWNERS = "blockMuncherAskOwners";
export const REQUESTS = "blockMuncherAskRequests";

export const grantPath = (grantId: string): string => `${GRANTS}/${grantId}`;
export const ownerPath = (ownerId: string): string => `${OWNERS}/${ownerId}`;
export const requestPath = (ownerId: string, requestId: string): string =>
  `${REQUESTS}/${ownerId}_${requestId}`;

export const Phase = {
  /** Originals kept privately. Nothing public. */
  Draft: "draft",
  /** Public lines confirmed and admitted; nothing sent yet. */
  Confirmed: "confirmed",
  /** Not sent: the public build helper has no room, or its limits could not be read. */
  Held: "held",
  /** Reserved for filing; the POST may be in flight, lost, or not yet made. */
  CreatingIssue: "creating-issue",
  /** The definitely-unsent filing was refused by GitHub. */
  CreateFailed: "create-failed",
  /** The issue exists and its number is saved; the label is not yet applied. */
  IssueBound: "issue-bound",
  /** The one label operation was started; its answer may be lost. */
  Labeling: "labeling",
  /** Labelled. Waiting for a verified result. */
  Building: "building",
  RetryingBuild: "retrying-build",
  /** The idea is public but the label was definitely not applied. */
  BuildHeld: "build-held",
  /** The idea is public but no verified result will come. */
  NeedsBuild: "needs-build",
  Ready: "ready",
} as const;
export type Phase = (typeof Phase)[keyof typeof Phase];

const PHASES = new Set<string>(Object.values(Phase));

/** Phases in which an idea is in flight: one owner has at most one of these. */
export const ACTIVE_PHASES: ReadonlySet<Phase> = new Set([
  Phase.CreatingIssue,
  Phase.IssueBound,
  Phase.Labeling,
  Phase.Building,
  Phase.RetryingBuild,
  Phase.BuildHeld,
]);
/** Phases an owner may walk away from by starting another idea. */
export const REPLACEABLE_PHASES: ReadonlySet<Phase> = new Set([
  Phase.Draft,
  Phase.Held,
  Phase.CreateFailed,
  Phase.NeedsBuild,
  Phase.Ready,
]);

export interface Lines {
  want: string;
  how: string;
}
export interface Confirmed extends Lines {
  marker: string;
  confirmedAtMs: number;
}
export interface IssueBinding {
  number: number;
  id: number;
}
export interface VerifiedResult {
  pr: number;
  commit: string;
  sha256: string;
  previewUrl: string;
}

export interface RequestRecord {
  schema: 1;
  ownerId: string;
  familyId: string;
  childId: string;
  requestId: string;
  phase: Phase;
  version: number;
  createdAtMs: number;
  updatedAtMs: number;
  /** The child's own words. Private. Never leaves the server except back to them. */
  originals: Lines | null;
  /** The public lines, immutable once set. A separate field from `originals`. */
  confirmed: Confirmed | null;
  holdReason: string | null;
  failureReason: string | null;
  stoppedRunId: number | null;
  retryOfRunId: number | null;
  retryStartedAtMs: number | null;
  retryCommentId: number | null;
  createAttempts: number;
  createStartedAtMs: number | null;
  createAmbiguousAtMs: number | null;
  issue: IssueBinding | null;
  labelAttempts: number;
  labelStartedAtMs: number | null;
  /** Set when a label POST got no clear answer: it may have landed, so it is never repeated. */
  labelAmbiguousAtMs: number | null;
  labeledAtMs: number | null;
  /** The last time a poll window was reserved (create lookup, build poll, Ready recheck). */
  lastPolledAtMs: number | null;
  result: VerifiedResult | null;
  /** When the accepted result was last confirmed against the live pull request. */
  readyCheckedAtMs: number | null;
}

export interface OwnerRecord {
  schema: 1;
  familyId: string;
  childId: string;
  /** Admission times (ms) inside the rolling week. */
  admits: number[];
  currentRequestId: string | null;
}

export interface GrantRecord {
  schema: 1;
  codeHash: string;
  familyId: string;
  childId: string;
  expiresAtMs: number;
  denyTerms: string[];
  revokedAtMs: number | null;
  deviceHash: string | null;
  redeemedAtMs: number | null;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numOrNull = (v: unknown): number | null => (isNum(v) ? v : null);
const strOrNull = (v: unknown): string | null => (typeof v === "string" ? v : null);

const positiveId = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;

function parseLines(v: unknown): Lines | null {
  return isRecord(v) && typeof v.want === "string" && typeof v.how === "string"
    ? { want: v.want, how: v.how }
    : null;
}

export interface Identity {
  ownerId: string;
  familyId: string;
  childId: string;
  requestId: string;
}

/** Parse a request document, and refuse one that is not THIS owner's. */
export function parseRequestRecord(data: unknown, expected: Identity): RequestRecord | null {
  if (!isRecord(data) || data.schema !== 1) return null;
  if (
    data.ownerId !== expected.ownerId ||
    data.familyId !== expected.familyId ||
    data.childId !== expected.childId ||
    data.requestId !== expected.requestId ||
    !REQUEST_ID_PATTERN.test(expected.requestId)
  ) {
    return null;
  }
  if (typeof data.phase !== "string" || !PHASES.has(data.phase)) return null;
  if (!isNum(data.version) || !isNum(data.createdAtMs) || !isNum(data.updatedAtMs)) return null;

  let confirmed: Confirmed | null = null;
  if (data.confirmed !== null && data.confirmed !== undefined) {
    const lines = parseLines(data.confirmed);
    const c = data.confirmed as Record<string, unknown>;
    if (!lines || typeof c.marker !== "string" || !MARKER_PATTERN.test(c.marker) || !isNum(c.confirmedAtMs)) {
      return null;
    }
    confirmed = { ...lines, marker: c.marker, confirmedAtMs: c.confirmedAtMs };
  }
  let issue: IssueBinding | null = null;
  if (isRecord(data.issue)) {
    if (!isNum(data.issue.number) || !isNum(data.issue.id)) return null;
    issue = { number: data.issue.number, id: data.issue.id };
  }
  // A stored result is believed only if it is exactly well formed AND its link is
  // exactly the one canonical address for its own two hashes. Anything else is
  // dropped (never repaired), so a damaged document can never serve a link.
  let result: VerifiedResult | null = null;
  if (isRecord(data.result)) {
    const r = data.result;
    if (
      typeof r.pr === "number" &&
      Number.isSafeInteger(r.pr) &&
      r.pr > 0 &&
      typeof r.commit === "string" &&
      /^[0-9a-f]{40}$/.test(r.commit) &&
      typeof r.sha256 === "string" &&
      /^[0-9a-f]{64}$/.test(r.sha256) &&
      r.previewUrl === buildPreviewUrl(r.commit, r.sha256)
    ) {
      result = { pr: r.pr, commit: r.commit, sha256: r.sha256, previewUrl: r.previewUrl };
    }
  }
  return {
    schema: 1,
    ownerId: expected.ownerId,
    familyId: expected.familyId,
    childId: expected.childId,
    requestId: expected.requestId,
    phase: data.phase as Phase,
    version: data.version,
    createdAtMs: data.createdAtMs,
    updatedAtMs: data.updatedAtMs,
    originals: parseLines(data.originals),
    confirmed,
    holdReason: strOrNull(data.holdReason),
    failureReason: strOrNull(data.failureReason),
    stoppedRunId: positiveId(data.stoppedRunId),
    retryOfRunId: positiveId(data.retryOfRunId),
    retryStartedAtMs: numOrNull(data.retryStartedAtMs),
    retryCommentId: positiveId(data.retryCommentId),
    createAttempts: isNum(data.createAttempts) ? data.createAttempts : 0,
    createStartedAtMs: numOrNull(data.createStartedAtMs),
    createAmbiguousAtMs: numOrNull(data.createAmbiguousAtMs),
    issue,
    labelAttempts: isNum(data.labelAttempts) ? data.labelAttempts : 0,
    labelStartedAtMs: numOrNull(data.labelStartedAtMs),
    labelAmbiguousAtMs: numOrNull(data.labelAmbiguousAtMs),
    labeledAtMs: numOrNull(data.labeledAtMs),
    lastPolledAtMs: numOrNull(data.lastPolledAtMs),
    result,
    readyCheckedAtMs: numOrNull(data.readyCheckedAtMs),
  };
}

export function parseOwnerRecord(
  data: unknown,
  expected: { familyId: string; childId: string },
): OwnerRecord | null {
  if (!isRecord(data) || data.schema !== 1) return null;
  if (data.familyId !== expected.familyId || data.childId !== expected.childId) return null;
  if (!Array.isArray(data.admits) || !data.admits.every(isNum)) return null;
  return {
    schema: 1,
    familyId: expected.familyId,
    childId: expected.childId,
    admits: data.admits as number[],
    currentRequestId:
      typeof data.currentRequestId === "string" && REQUEST_ID_PATTERN.test(data.currentRequestId)
        ? data.currentRequestId
        : null,
  };
}

export function freshOwner(familyId: string, childId: string): OwnerRecord {
  return { schema: 1, familyId, childId, admits: [], currentRequestId: null };
}

export function parseGrantRecord(data: unknown, grantId: string): GrantRecord | null {
  if (!isRecord(data) || data.schema !== 1) return null;
  if (data.codeHash !== grantId) return null;
  if (!isStr(data.familyId) || !isStr(data.childId) || !isNum(data.expiresAtMs)) return null;
  return {
    schema: 1,
    codeHash: grantId,
    familyId: data.familyId,
    childId: data.childId,
    expiresAtMs: data.expiresAtMs,
    denyTerms: Array.isArray(data.denyTerms) ? data.denyTerms.filter((t): t is string => typeof t === "string") : [],
    revokedAtMs: numOrNull(data.revokedAtMs),
    deviceHash: strOrNull(data.deviceHash),
    redeemedAtMs: numOrNull(data.redeemedAtMs),
  };
}

export function freshRequest(identity: Identity, now: number): RequestRecord {
  return {
    schema: 1,
    ...identity,
    phase: Phase.Draft,
    version: 0,
    createdAtMs: now,
    updatedAtMs: now,
    originals: null,
    confirmed: null,
    holdReason: null,
    failureReason: null,
    stoppedRunId: null,
    retryOfRunId: null,
    retryStartedAtMs: null,
    retryCommentId: null,
    createAttempts: 0,
    createStartedAtMs: null,
    createAmbiguousAtMs: null,
    issue: null,
    labelAttempts: 0,
    labelStartedAtMs: null,
    labelAmbiguousAtMs: null,
    labeledAtMs: null,
    lastPolledAtMs: null,
    result: null,
    readyCheckedAtMs: null,
  };
}
