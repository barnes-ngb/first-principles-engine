// ── The public contract with the game repository ─────────────────────────────
//
// Three things cross the line between this app and the game's workflow, and each
// is written down here exactly once:
//
//   1. the ISSUE the app files (title + body, built only from the confirmed
//      public lines and the opaque marker);
//   2. the RESULT COMMENT the workflow's own `github-actions[bot]` posts back;
//   3. the URLs a verified result is allowed to produce.
//
// ── Status of (2) and (3) ───────────────────────────────────────────────────
// The comment shape below is this app's side of the contract, written from the
// run-prompt. The game repository and its workflow were not readable in the run
// that wrote this, so the workflow must be checked against `RESULT_COMMENT_LINES`
// and the path templates in the server configuration BEFORE the feature is
// turned on. Until they agree the result is simply never accepted — the check is
// strict and fails closed, so a mismatch shows as "building" and then "the build
// did not finish", never as a wrong link.

import {
  ASK_PROMPT_HOW,
  ASK_PROMPT_WANT,
  isPreviewUrl,
} from "../shared/blockMuncherAskText.js";
import {
  BLOCK_MUNCHER_REPO,
  ISSUES_WEB_BASE,
  PAGES_ORIGIN,
  RAW_ORIGIN,
  expandTemplate,
  type BlockMuncherConfig,
} from "./config.js";
import { MARKER_PATTERN } from "./ids.js";

export interface IssueContent {
  title: string;
  body: string;
}

/** Title: fixed words plus the marker's short tail. No child text in a title. */
export function buildIssueContent(input: {
  publicWant: string;
  publicHow: string;
  marker: string;
}): IssueContent {
  if (!MARKER_PATTERN.test(input.marker)) throw new Error("bad marker");
  return {
    title: `Kid request ${input.marker.slice(-8)}`,
    body: [
      `**${ASK_PROMPT_WANT}**`,
      input.publicWant,
      "",
      `**${ASK_PROMPT_HOW}**`,
      input.publicHow,
      "",
      `Request: ${input.marker}`,
    ].join("\n"),
  };
}

/** Does an issue title/body equal EXACTLY what we would have filed? */
export function issueMatches(
  issue: { title: string; body: string | null },
  expected: IssueContent,
): boolean {
  return issue.title === expected.title && (issue.body ?? "").replace(/\r\n/g, "\n") === expected.body;
}

/** The canonical issue page, built from a number we derived — never a client URL. */
export function issueWebUrl(issueNumber: number): string {
  if (!Number.isSafeInteger(issueNumber) || issueNumber <= 0) throw new Error("bad issue");
  return `${ISSUES_WEB_BASE}/${issueNumber}`;
}

// ── The result comment ──────────────────────────────────────────────────────

/** The marker that makes a comment a candidate result at all. */
export const RESULT_COMMENT_MARKER = "<!-- block-muncher-kid-request-result v1 -->";

/**
 * The whole comment, line by line. Nothing else is allowed in the body: an edit
 * that appends a line, a different link, or a second result is a different body.
 */
export const RESULT_COMMENT_LINES = [
  RESULT_COMMENT_MARKER,
  "Preview ready for issue #<issue>.",
  "Pull request: #<pr>",
  "Commit: <40 lowercase hex>",
  "SHA-256: <64 lowercase hex>",
] as const;

const RESULT_COMMENT =
  /^<!-- block-muncher-kid-request-result v1 -->\nPreview ready for issue #([1-9][0-9]{0,8})\.\nPull request: #([1-9][0-9]{0,8})\nCommit: ([0-9a-f]{40})\nSHA-256: ([0-9a-f]{64})\n?$/;

export interface ParsedResult {
  issue: number;
  pr: number;
  commit: string;
  sha256: string;
}

export function parseResultComment(body: string): ParsedResult | null {
  const m = RESULT_COMMENT.exec(body.replace(/\r\n/g, "\n"));
  if (!m) return null;
  return { issue: Number(m[1]), pr: Number(m[2]), commit: m[3], sha256: m[4] };
}

/** Does a body CLAIM to be a result, whether or not it is well formed? */
export const claimsToBeResult = (body: string): boolean => body.includes("block-muncher-kid-request-result");

// ── URLs ────────────────────────────────────────────────────────────────────

export function branchFor(config: BlockMuncherConfig, issue: number): string {
  return expandTemplate(config.branchTemplate, { issue });
}

/** The exact public Raw URL of the binary at the verified commit. */
export function rawUrlFor(config: BlockMuncherConfig, r: ParsedResult): string {
  const path = expandTemplate(config.rawPathTemplate, { issue: r.issue, pr: r.pr, sha: r.commit });
  return `${RAW_ORIGIN}/${BLOCK_MUNCHER_REPO}/${r.commit}/${path}`;
}

/** The canonical Pages URL — built from verified numbers, never reflected. */
export function previewUrlFor(config: BlockMuncherConfig, r: ParsedResult): string {
  return `${PAGES_ORIGIN}${expandTemplate(config.pagesPathTemplate, { issue: r.issue, pr: r.pr, sha: r.commit })}`;
}

// `isPreviewUrl` — the one shape a preview address may have — is defined in the
// shared module, so the tablet and this file cannot disagree about it.
export { isPreviewUrl };
