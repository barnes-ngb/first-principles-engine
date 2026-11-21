// ── Is this build really ready? ──────────────────────────────────────────────
//
// A "Ready" card is a link a child will tap, so this is the one place the app
// decides to show one — and it believes nothing it has not checked:
//
//   1. exactly one TRUSTED result comment on the issue we filed: authored by the
//      original `github-actions[bot]` (login, numeric id and type), never edited,
//      with the whole reviewed shape and the right issue number;
//   2. the pull request it names is open, unmerged, from THIS repository's own
//      branch for THIS issue, into the expected base, and its CURRENT head is the
//      full commit the comment names;
//   3. the published binary, fetched from the exact public Raw URL (fixed host,
//      no redirect, capped), hashes to the comment's SHA-256;
//   4. the pull request is read AGAIN afterwards and still has that head, so a
//      push that landed during the check is refused rather than blessed.
//
// Only then is the canonical Pages URL BUILT (from verified numbers, never taken
// from the comment). Anything that does not fit is `rejected` with a fixed
// reason; anything that could not be read is `unavailable` and is simply tried
// again later. Nothing here ever returns a link it did not construct.

import {
  BLOCK_MUNCHER_REPO,
  RAW_MAX_BYTES,
  TRUSTED_RESULT_AUTHOR,
  type BlockMuncherConfig,
} from "./config.js";
import {
  branchFor,
  claimsToBeResult,
  parseResultComment,
  previewUrlFor,
  rawUrlFor,
  type ParsedResult,
} from "./contract.js";
import type { GhComment, GitHubPort } from "./githubPort.js";
import { safeEqualHex, sha256Hex } from "./ids.js";

export const RejectReason = {
  Edited: "edited",
  Malformed: "malformed",
  Foreign: "foreign",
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
  | { kind: "rejected"; reason: RejectReason }
  | { kind: "ready"; result: { pr: number; commit: string; sha256: string; previewUrl: string } };

const trusted = (c: GhComment): boolean =>
  c.user.login === TRUSTED_RESULT_AUTHOR.login &&
  c.user.id === TRUSTED_RESULT_AUTHOR.id &&
  c.user.type === "Bot";

export async function verifyReady(
  gh: GitHubPort,
  config: BlockMuncherConfig,
  issueNumber: number,
): Promise<ReadyVerdict> {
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
  if (mine.length === 0) return { kind: "pending" };
  if (mine.length > 1) return { kind: "rejected", reason: RejectReason.Ambiguous };
  const comment = mine[0];

  if (comment.createdAt !== comment.updatedAt) {
    return { kind: "rejected", reason: RejectReason.Edited };
  }
  const parsed: ParsedResult | null = parseResultComment(comment.body);
  if (!parsed) return { kind: "rejected", reason: RejectReason.Malformed };
  if (parsed.issue !== issueNumber) return { kind: "rejected", reason: RejectReason.Foreign };

  try {
    const pull = await gh.getPull(parsed.pr);
    if (pull === null) return { kind: "rejected", reason: RejectReason.PullMissing };
    const expectedBranch = branchFor(config, issueNumber);
    if (
      pull.number !== parsed.pr ||
      pull.state !== "open" ||
      pull.merged ||
      pull.headRepo !== BLOCK_MUNCHER_REPO ||
      pull.baseRepo !== BLOCK_MUNCHER_REPO ||
      pull.headRef !== expectedBranch ||
      pull.baseRef !== config.baseBranch
    ) {
      return { kind: "rejected", reason: RejectReason.PullMismatch };
    }
    if (pull.headSha !== parsed.commit) return { kind: "rejected", reason: RejectReason.Moved };

    const raw = await gh.fetchRaw(rawUrlFor(config, parsed), RAW_MAX_BYTES);
    if (raw.kind === "too-large") return { kind: "rejected", reason: RejectReason.Oversize };
    if (raw.kind === "redirect") return { kind: "rejected", reason: RejectReason.Redirect };
    if (raw.kind !== "ok") return { kind: "unavailable" };
    if (!safeEqualHex(sha256Hex(raw.bytes), parsed.sha256)) {
      return { kind: "rejected", reason: RejectReason.Digest };
    }

    const again = await gh.getPull(parsed.pr);
    if (
      again === null ||
      again.state !== "open" ||
      again.merged ||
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
        previewUrl: previewUrlFor(config, parsed),
      },
    };
  } catch {
    return { kind: "unavailable" };
  }
}
