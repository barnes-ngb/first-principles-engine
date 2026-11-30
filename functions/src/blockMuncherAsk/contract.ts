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
// Verified against the game's default branch at commit
// 28ef35d4a567db0d24b088bdb4d7b3e5f967765f. The workflow writes ONE issue comment
// of this exact shape on success (numbers, hashes and the three bullets vary):
//
//   A proposed change is open for an owner to review: https://github.com/barnes-ngb/block-muncher/pull/<pr>
//   Preview: https://barnes-ngb.github.io/block-muncher/preview/?commit=<40 hex>&sha256=<64 hex>
//   <blank line>
//   Automatic description of the intended change; it is unreviewed and may not match the code. Check the preview and the diff.
//   - <plain bullet>
//   - <plain bullet>
//   - <plain bullet>
//
// The comment names NO issue number. Its owner is established by where it was
// read — the comments endpoint of the one issue this app filed — and by the pull
// request it names being the branch `claude/kid-request-issue-<issue>` of the
// game repository itself. The note and the three bullets describe the change to
// people; they are only shape-checked, never trusted as a readiness signal, and
// never copied out to any other service or to the child's screen.

import {
  ASK_PROMPT_HOW,
  ASK_PROMPT_WANT,
  buildPreviewUrl,
  isPreviewUrl,
} from "../shared/blockMuncherAskText.js";
import {
  BLOCK_MUNCHER_REPO,
  ISSUES_WEB_BASE,
  RAW_ORIGIN,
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

/** The fixed first sentence, and the fixed note that follows the preview line. */
export const RESULT_LEAD = "A proposed change is open for an owner to review: ";
export const RESULT_NOTE =
  "Automatic description of the intended change; it is unreviewed and may not match the code. Check the preview and the diff.";

/**
 * A plain bullet: words and simple punctuation only, no leading or trailing
 * space, no markup characters, bounded. Anything else makes the whole comment
 * malformed rather than being half-believed.
 */
const BULLET = String.raw`[A-Za-z0-9](?:[A-Za-z0-9 .,;:!?'"%+=()-]{0,238}[A-Za-z0-9.!?)'"])?`;

const RESULT_COMMENT = new RegExp(
  "^" +
    "A proposed change is open for an owner to review: https://github\\.com/barnes-ngb/block-muncher/pull/([1-9][0-9]{0,8})\\n" +
    "Preview: https://barnes-ngb\\.github\\.io/block-muncher/preview/\\?commit=([0-9a-f]{40})&sha256=([0-9a-f]{64})\\n" +
    "\\n" +
    "Automatic description of the intended change; it is unreviewed and may not match the code\\. Check the preview and the diff\\.\\n" +
    `- (${BULLET})\\n- (${BULLET})\\n- (${BULLET})` +
    "\\n?$",
);

/** A link-like or address-like bullet is refused even though its characters pass. */
const LINKISH = /https?:|www\.|:\/\/|@/i;

export interface ParsedResult {
  pr: number;
  commit: string;
  sha256: string;
}

/**
 * Strictly parse the comment. CRLF is read as LF (one consistent rule, applied to
 * the whole body); a lone CR, a different link, a changed note, an extra or
 * missing line, or a bullet that is not plain makes the body `null`. Only the
 * pull request number and the two hashes are returned — never the prose.
 */
export function parseResultComment(body: string): ParsedResult | null {
  const m = RESULT_COMMENT.exec(body.replace(/\r\n/g, "\n"));
  if (!m) return null;
  if ([m[4], m[5], m[6]].some((bullet) => LINKISH.test(bullet))) return null;
  return { pr: Number(m[1]), commit: m[2], sha256: m[3] };
}

/** Does a body CLAIM to be the workflow's result, whether or not it is well formed? */
export const claimsToBeResult = (body: string): boolean => body.includes(RESULT_LEAD);

// The workflow emits one fixed sentence followed by the exact run URL.
const BUILD_STOPS = {
  "run-too-old": "Held: this run waited too long to start, so no automatic proposal was made. Nothing was changed. Ask an owner to file this idea again.",
  "held-budget": "Held: the weekly limit for automatic game ideas is reached, or could not be confirmed. Nothing was changed. Ask an owner to file this idea again after the limit resets.",
  "refused-request": "This request could not be used as a game idea (too long, empty, or not game-only). Nothing was changed.",
  "model-failed": "The automatic helper did not return an answer. Nothing was changed.",
  "proposal-rejected": "The automatic proposal broke a repository rule and was discarded. Nothing was changed.",
  "build-failed": "The proposed change did not build, so it was discarded. Nothing was changed.",
  "validation-failed": "The built proposal did not pass the independent check, so it was discarded. Nothing was changed.",
  "stale-before-publish": "This issue or the default branch changed while the proposal was being made, so it was discarded. Nothing was changed.",
  "publish-failed": "The automatic run stopped before a proposal was published. Nothing was merged.",
} as const;

export type BuildStopCode = keyof typeof BUILD_STOPS;

const RETRYABLE_BUILD_STOPS = new Set<string>(["model-failed", "proposal-rejected", "build-failed", "validation-failed"]);
export const isRetryableBuildStop = (code: string | null): boolean => code !== null && RETRYABLE_BUILD_STOPS.has(code);

export const RETRY_PREFIX = "Block Muncher retry v1 ";

/** Only the failed run and a digest of the approved public issue cross this boundary. */
export function buildRetryCommand(runId: number, issueDigest: string): string {
  if (!Number.isSafeInteger(runId) || runId <= 0 || !/^[a-f0-9]{64}$/.test(issueDigest)) {
    throw new Error("invalid build retry");
  }
  return RETRY_PREFIX + runId + " " + issueDigest;
}

export function parseBuildStop(body: string): { code: BuildStopCode; runId: number } | null {
  const delimiter = " Run: https://github.com/barnes-ngb/block-muncher/actions/runs/";
  const [text, runId] = body.split(delimiter);
  const code = (Object.keys(BUILD_STOPS) as BuildStopCode[]).find((key) => BUILD_STOPS[key] === text);
  if (!code || !/^[1-9][0-9]{0,15}$/.test(runId ?? "") || !Number.isSafeInteger(Number(runId))) return null;
  return body === BUILD_STOPS[code] + delimiter + runId ? { code, runId: Number(runId) } : null;
}

// ── URLs ────────────────────────────────────────────────────────────────────

/** The exact public Raw URL of the binary at the verified commit. */
export function rawUrlFor(r: ParsedResult): string {
  if (!/^[0-9a-f]{40}$/.test(r.commit)) throw new Error("bad commit");
  return `${RAW_ORIGIN}/${BLOCK_MUNCHER_REPO}/${r.commit}/assets/js/binary.js`;
}

/** The canonical Pages URL — built afresh from the two hex tokens, never reflected. */
export const previewUrlFor = (r: { commit: string; sha256: string }): string =>
  buildPreviewUrl(r.commit, r.sha256);

// `isPreviewUrl` — the one shape a preview address may have — is defined in the
// shared module, so the tablet and this file cannot disagree about it.
export { isPreviewUrl };
