// ── Is this build really ready? ──────────────────────────────────────────────
//
// A "Ready" card is a link a child will tap, so this is the one place the app
// decides to show one — and it believes nothing it has not checked:
//
//   1. exactly one TRUSTED result comment on the issue we filed, read from that
//      issue's own comments endpoint: authored by the original
//      `github-actions[bot]` (login, numeric id and type), never edited, with the
//      whole reviewed shape. The comment names no issue; the issue it sits on —
//      the one number this app already bound to the request — is its owner;
//   2. the pull request it names is open, unmerged, from THIS repository's own
//      branch `claude/kid-request-issue-<issue>` into `master` of this same
//      repository, and its CURRENT head is the full commit the comment names;
//   3. the published binary, fetched from the exact public Raw URL (fixed host,
//      no redirect, capped), hashes to the comment's SHA-256;
//   4. the pull request is read AGAIN afterwards and still has that head, so a
//      push that landed during the check is refused rather than blessed.
//
// Only then is the canonical Pages URL BUILT (afresh, from the two validated hex
// tokens, never taken from the comment). The comment's note and its three bullets
// are human prose: they are never used as a readiness signal and never copied to
// any other service. Anything that does not fit is `rejected` with a fixed
// reason; anything that could not be read is `unavailable` and is simply tried
// again later. Nothing here ever returns a link it did not construct.
//
// `recheckReady` is the same pull-request test, run again later against the
// immutable commit a Ready answer was accepted for, so a link is never served
// forever after its pull request closes, merges or moves.

import {
  BASE_BRANCH,
  BLOCK_MUNCHER_REPO,
  RAW_MAX_BYTES,
  TRUSTED_RESULT_AUTHOR,
  WORKFLOW_FILE,
  type BlockMuncherConfig,
  branchForIssue,
} from "./config.js";
import { claimsToBeResult, parseBuildStop, parseResultComment, previewUrlFor, rawUrlFor, type BuildStopCode } from "./contract.js";
import type { GhComment, GhPull, GitHubPort } from "./githubPort.js";
import { safeEqualHex, sha256Hex } from "./ids.js";

export const RejectReason = {
  Edited: "edited",
  Malformed: "malformed",
  Ambiguous: "ambiguous",
  PullMissing: "pull-missing",
  PullMismatch: "pull-mismatch",
  Moved: "moved",
  Digest: "digest",
  Oversize: "oversize",
  Redirect: "redirect",
} as const;
export type RejectReason = (typeof RejectReason)[keyof typeof RejectReason];

export type ReadyVerdict =
  | { kind: "pending" }
  | { kind: "unavailable" }
  | { kind: "stopped"; code: BuildStopCode; runId: number }
  | { kind: "rejected"; reason: RejectReason }
  | { kind: "ready"; result: { pr: number; commit: string; sha256: string; previewUrl: string } };

const trusted = (c: GhComment): boolean =>
  c.user.login === TRUSTED_RESULT_AUTHOR.login &&
  c.user.id === TRUSTED_RESULT_AUTHOR.id &&
  c.user.type === TRUSTED_RESULT_AUTHOR.type;

/** Is this the open, same-repository pull request for THIS issue, into the base? */
export function isIssuePull(pull: GhPull, prNumber: number, issueNumber: number): boolean {
  return (
    pull.number === prNumber &&
    pull.state === "open" &&
    !pull.merged &&
    pull.headRepo === BLOCK_MUNCHER_REPO &&
    pull.baseRepo === BLOCK_MUNCHER_REPO &&
    pull.headRef === branchForIssue(issueNumber) &&
    pull.baseRef === BASE_BRANCH
  );
}

export interface BuildAttempt {
  title: string;
  since: number;
  config: Pick<BlockMuncherConfig, "botId" | "botLogin">;
  retryCommentId: number | null;
  retryOfRunId: number | null;
}

async function verifyStop(gh: GitHubPort, comments: GhComment[], attempt: BuildAttempt): Promise<ReadyVerdict> {
  const matching = comments.flatMap((comment) => {
    if (!trusted(comment) || comment.createdAt !== comment.updatedAt ||
        !(Date.parse(comment.createdAt) >= attempt.since)) return [];
    const stop = parseBuildStop(comment.body);
    return stop && stop.runId !== attempt.retryOfRunId ? [stop] : [];
  });
  if (matching.length === 0) return { kind: "pending" };
  try {
    const verified: typeof matching = [];
    for (const stop of matching) {
      const run = await gh.getWorkflowRun(stop.runId);
      if (run?.status === "completed" && run.conclusion === "failure" &&
          run.id === stop.runId && run.attempt === 1 && run.branch === BASE_BRANCH &&
          run.path === ".github/workflows/" + WORKFLOW_FILE &&
          run.event === (attempt.retryCommentId === null ? "issues" : "issue_comment") &&
          run.title === (attempt.retryCommentId === null ? attempt.title : attempt.title + ' retry ' + attempt.retryCommentId) &&
          Date.parse(run.createdAt) >= attempt.since &&
          run.actor.id === attempt.config.botId && run.actor.login === attempt.config.botLogin &&
          run.actor.type === "Bot") verified.push(stop);
    }
    return verified.length === 1 ? { kind: "stopped", ...verified[0] } : { kind: "pending" };
  } catch {
    return { kind: "unavailable" };
  }
}

export async function verifyReady(gh: GitHubPort, issueNumber: number, attempt?: BuildAttempt): Promise<ReadyVerdict> {
  let comments: GhComment[] | null;
  try {
    comments = await gh.listIssueComments(issueNumber);
  } catch {
    return { kind: "unavailable" };
  }
  if (comments === null) return { kind: "unavailable" };

  // Only the trusted author's comments count. Anyone else — including a human
  // pasting the exact shape — is ignored, never an "ambiguity".
  const mine = comments.filter((c) => trusted(c) && claimsToBeResult(c.body));
  if (mine.length === 0) return attempt ? verifyStop(gh, comments, attempt) : { kind: "pending" };
  if (mine.length > 1) return { kind: "rejected", reason: RejectReason.Ambiguous };
  const comment = mine[0];

  if (comment.createdAt !== comment.updatedAt) {
    return { kind: "rejected", reason: RejectReason.Edited };
  }
  const parsed = parseResultComment(comment.body);
  if (!parsed) return { kind: "rejected", reason: RejectReason.Malformed };

  try {
    const pull = await gh.getPull(parsed.pr);
    if (pull === null) return { kind: "rejected", reason: RejectReason.PullMissing };
    if (!isIssuePull(pull, parsed.pr, issueNumber)) {
      return { kind: "rejected", reason: RejectReason.PullMismatch };
    }
    if (pull.headSha !== parsed.commit) return { kind: "rejected", reason: RejectReason.Moved };

    const raw = await gh.fetchRaw(rawUrlFor(parsed), RAW_MAX_BYTES);
    if (raw.kind === "too-large") return { kind: "rejected", reason: RejectReason.Oversize };
    if (raw.kind === "redirect") return { kind: "rejected", reason: RejectReason.Redirect };
    if (raw.kind !== "ok") return { kind: "unavailable" };
    if (!safeEqualHex(sha256Hex(raw.bytes), parsed.sha256)) {
      return { kind: "rejected", reason: RejectReason.Digest };
    }

    const again = await gh.getPull(parsed.pr);
    if (
      again === null ||
      !isIssuePull(again, parsed.pr, issueNumber) ||
      again.headSha !== parsed.commit
    ) {
      return { kind: "rejected", reason: RejectReason.Moved };
    }

    return {
      kind: "ready",
      result: {
        pr: parsed.pr,
        commit: parsed.commit,
        sha256: parsed.sha256,
        previewUrl: previewUrlFor(parsed),
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}

export type RecheckVerdict = "still-ready" | "mismatch" | "unavailable";

/**
 * Re-test an ACCEPTED result against the pull request as it is now. The commit
 * (and so the binary it names) is immutable, so only the pull request is read: it
 * must still be the open, same-repository pull request for this issue, still
 * headed by exactly that commit. A missing, closed, merged, re-targeted or moved
 * pull request is a confirmed `mismatch`; an unreadable one is `unavailable`.
 */
export async function recheckReady(
  gh: GitHubPort,
  issueNumber: number,
  accepted: { pr: number; commit: string },
): Promise<RecheckVerdict> {
  try {
    const pull = await gh.getPull(accepted.pr);
    if (pull === null) return "mismatch";
    if (!isIssuePull(pull, accepted.pr, issueNumber) || pull.headSha !== accepted.commit) {
      return "mismatch";
    }
    return "still-ready";
  } catch {
    return "unavailable";
  }
}
