// ── Block Muncher "Ask for a change": the public-text rule (LOCAL-VISION-007) ─
//
// ONE definition, compiled by both projects (ARCH-47 rules: no imports, pure,
// explicit shapes). The child's tablet runs it to say "that line can't be posted"
// before anything leaves the device; the Cloud Function runs the SAME function
// again, because the tablet is never trusted — the server is what refuses.
//
// Only two lines can ever reach the public GitHub issue: the child's two
// CONFIRMED public lines. This module decides whether a line may be one.
//
// It is deliberately an ALLOW-list. A line is accepted only if, after
// normalisation, it is plain ASCII words and a small set of punctuation. That
// one rule removes, without a pattern for each: markdown (links, images, tables,
// headings, code), HTML, @-mentions, #-references, emoji, zero-width and
// right-to-left tricks, and every non-ASCII look-alike. What is left is checked
// for contact details, personal markers and known name terms.
//
// A refusal carries a fixed CODE and never the text that caused it, so the
// reason cannot be turned into an echo of what the child typed.

/** Longest public line, after normalisation. */
export const PUBLIC_LINE_MAX = 200;
/** Shortest public line that says anything. */
export const PUBLIC_LINE_MIN = 4;
/** Longest PRIVATE original (the child's own words, kept private). */
export const ORIGINAL_MAX = 600;
/** Most deny terms a grant may carry. */
export const DENY_TERMS_MAX = 40;

/** Child name terms every grant implicitly carries (a grant adds more). */
export const BUILTIN_DENY_TERMS: readonly string[] = ["lincoln", "london"];

export const PublicTextProblem = {
  Empty: "empty",
  TooShort: "too-short",
  TooLong: "too-long",
  /** Anything outside the plain-words allow-list, or text that changes when normalised. */
  Shape: "shape",
  Contact: "contact",
  Personal: "personal",
  Name: "name",
} as const;
export type PublicTextProblem =
  (typeof PublicTextProblem)[keyof typeof PublicTextProblem];

export type PublicLineVerdict =
  | { ok: true; text: string }
  | { ok: false; problem: PublicTextProblem };

/** What the child is told, per problem. Fixed; never built from their text. */
export const PUBLIC_PROBLEM_LINES: Readonly<Record<PublicTextProblem, string>> = {
  empty: "Write something here first.",
  "too-short": "Add a few more words so it makes sense.",
  "too-long": "That line is too long. Make it shorter.",
  shape:
    "Use plain words only for the public lines. Letters, numbers and simple punctuation work.",
  contact:
    "Leave out emails, phone numbers, websites and ways to reach you. Everyone can read these lines.",
  personal:
    "Leave out things about you, like your name, age, home or school. Everyone can read these lines.",
  name: "Leave out names. Everyone can read these lines.",
};

// Zero-width (U+200B–U+200F), bidirectional-control (U+202A–U+202E, U+2060–U+206F)
// and byte-order (U+FEFF) characters, plus C0/C1 controls other than ordinary
// whitespace. Written as explicit escapes so the source holds no invisible text.
// eslint-disable-next-line no-control-regex
const INVISIBLE = /[\u{0000}-\u{0008}\u{000B}\u{000C}\u{000E}-\u{001F}\u{007F}-\u{009F}\u{200B}-\u{200F}\u{202A}-\u{202E}\u{2060}-\u{206F}\u{FEFF}]/u;
/** The ONLY characters a public line may contain. */
const ALLOWED = /^[A-Za-z0-9 .,!?'’"“”:;()-]+$/;

/**
 * The one normal form. A confirmed line must equal its own normal form, so the
 * text the child SAW is byte-for-byte the text that is posted — nothing is
 * silently rewritten between the preview and the issue.
 */
export function normalizePublicLine(raw: string): string {
  return raw.normalize("NFKC").replace(/\s+/g, " ").trim();
}

/**
 * Lower-case letters only, so "L i n-c0ln" can't hide a name. A "1" can stand
 * for an "i" or an "l", so both readings are produced.
 */
function squashes(text: string): string[] {
  const base = text
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s");
  return [base.replace(/1/g, "i"), base.replace(/1/g, "l")].map((s) => s.replace(/[^a-z]/g, ""));
}

/** Letters, digits and nothing else, lower-cased; 3–30 long; unique; capped. */
export function normalizeDenyTerms(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<string>();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const term = item.normalize("NFKC").toLowerCase().replace(/[^a-z]/g, "");
    if (term.length >= 3 && term.length <= 30) out.add(term);
    if (out.size >= DENY_TERMS_MAX) break;
  }
  return [...out];
}

const CONTACT_PATTERNS: readonly RegExp[] = [
  /@/,
  /https?:|www\.|:\/\//i,
  // a bare address such as "name.com" (no space after the dot)
  /[a-z0-9-]{2,}\.(com|net|org|io|gg|me|us|co|app|dev|tv|ly|xyz|info|edu|gov|ca|uk|de|fr|ru|cn|jp|in|au|biz|online|site|link|page|games?)\b/i,
  /\b(text|call|email|e-mail|dm|message|add|follow|friend|contact) (me|us)\b/i,
  /\bmy (phone|number|cell|email|e-mail|address|username|user name|handle|discord|snap|snapchat|insta|instagram|tiktok|roblox name)\b/i,
  /\b(discord|snapchat|whatsapp|telegram|gmail|hotmail|yahoo|outlook)\b/i,
];

const PERSONAL_PATTERNS: readonly RegExp[] = [
  /\bmy (real |first |last |full )?name\b/i,
  /\bi am \d/i,
  /\bi['’]?m \d/i,
  /\b\d{1,2} ?(years? old|yrs? old|yo)\b/i,
  /\bi (live|go to|am in|am from)\b/i,
  /\bwe live\b/i,
  /\bmy (age|birthday|home|house|street|town|city|school|class|classroom|teacher|grade|address|mom|mother|dad|father|parents?|brother|sister|family|neighbou?r)\b/i,
  /\b\d+ [a-z]+ (street|st|road|rd|avenue|ave|lane|ln|drive|dr|court|ct|way|blvd)\b/i,
];

/** Digits anywhere in the line: a phone or an address needs seven. */
function digitCount(text: string): number {
  return (text.match(/\d/g) ?? []).length;
}

/**
 * May this be one of the two public lines?
 *
 * `rawLine` must ALREADY be in its normal form — the server passes exactly what
 * the tablet sent, so a line that normalisation would change is refused as a
 * `shape` problem rather than quietly repaired.
 */
export function checkPublicLine(
  rawLine: unknown,
  denyTerms: readonly string[] = [],
): PublicLineVerdict {
  if (typeof rawLine !== "string") {
    return { ok: false, problem: PublicTextProblem.Shape };
  }
  if (rawLine.length > PUBLIC_LINE_MAX * 4) {
    return { ok: false, problem: PublicTextProblem.TooLong };
  }
  if (INVISIBLE.test(rawLine)) {
    return { ok: false, problem: PublicTextProblem.Shape };
  }
  const text = normalizePublicLine(rawLine);
  if (text.length === 0) return { ok: false, problem: PublicTextProblem.Empty };
  if (text !== rawLine) return { ok: false, problem: PublicTextProblem.Shape };
  if (text.length > PUBLIC_LINE_MAX) {
    return { ok: false, problem: PublicTextProblem.TooLong };
  }

  // Contact, personal and name checks come BEFORE the shape rule so a line with
  // an "@" is told it has contact details, not "use plain words".
  if (CONTACT_PATTERNS.some((p) => p.test(text)) || digitCount(text) >= 7) {
    return { ok: false, problem: PublicTextProblem.Contact };
  }
  if (PERSONAL_PATTERNS.some((p) => p.test(text))) {
    return { ok: false, problem: PublicTextProblem.Personal };
  }
  const squashed = squashes(text);
  const words = text.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(" ");
  const terms = [...new Set([...BUILTIN_DENY_TERMS, ...normalizeDenyTerms(denyTerms)])];
  for (const term of terms) {
    const hit =
      term.length >= 5 ? squashed.some((s) => s.includes(term)) : words.includes(term);
    if (hit) return { ok: false, problem: PublicTextProblem.Name };
  }

  if (!ALLOWED.test(text)) return { ok: false, problem: PublicTextProblem.Shape };
  if (text.length < PUBLIC_LINE_MIN || (text.match(/[A-Za-z]/g) ?? []).length < 3) {
    return { ok: false, problem: PublicTextProblem.TooShort };
  }
  return { ok: true, text };
}

/** The prompts the child sees, and the headings the public issue carries. */
export const ASK_PROMPT_WANT = "What do you want to change?";
export const ASK_PROMPT_HOW = "How will you know it worked?";

/** Fixed sentences for every non-text refusal, by code. */
export const ASK_MESSAGES = {
  disabled: "Asking for a change is not turned on for this tablet.",
  denied: "This tablet is not set up to ask for changes.",
  "bad-request": "That did not look right. Check it and try again.",
  conflict: "That idea was already sent with different words.",
  busy: "One idea is already on its way. Wait for it to finish first.",
  quota: "That is the most ideas for this week. Try again later.",
  unavailable: "Could not reach the build helper. Your words are kept. Try again soon.",
  "not-found": "That idea could not be found.",
} as const;
export type AskErrorCode = keyof typeof ASK_MESSAGES;

/** What a request is doing, in words a child can read. Fixed. */
export const ASK_STATE_LINES = {
  saved: "Saved on this tablet's helper. Nothing is public yet.",
  waiting: "Waiting to be sent.",
  sending: "Sending it to GitHub…",
  checking: "Checking that it reached GitHub…",
  building: "Building your change. This can take a while.",
  rechecking: "Checking that your change is still ready…",
  held: "Not sent yet. The build helper is full right now. Your words are kept.",
  failed: "That did not send. Your words are kept. You can try again.",
  ready: "Your change is ready to play!",
  moved: "That preview changed or closed, so its link was taken away. Nothing will rebuild by itself.",
  "sent-held": "Your idea is on GitHub, but the build has not started. Nothing is queued for you.",
  "sent-failed": "Your idea is on GitHub, but the build did not finish. It will not start by itself.",
  "build-stopped": "The build stopped. Your idea is saved on GitHub.",
  "retrying-build": "Checking your retry. Your idea is saved.",
  "retry-held": "The builder is busy. Try the same idea again later.",
  "retry-unavailable": "Your idea is saved. We could not start the retry right now.",
  "retry-changed": "A grown-up needs to check this idea on GitHub before it can build again.",
} as const;
export type AskStateLine = keyof typeof ASK_STATE_LINES;

/** The UI states, in the words the card draws. */
export type AskUiState =
  | "saved"
  | "waiting"
  | "sending"
  | "building"
  | "held"
  | "failed"
  | "ready"
  | "sent-held"
  | "sent-failed";

// ── The one preview address ─────────────────────────────────────────────────
//
// The game workflow publishes exactly this shape, and nothing else is ever a
// preview: the fixed Pages origin, the fixed `/block-muncher/preview/` path, the
// two query keys in this order, a 40-hex commit and a 64-hex SHA-256 — no extra
// key, no fragment. The server BUILDS the address from two validated tokens and
// checks it with this; the tablet checks it again before drawing a link.
export const PREVIEW_URL_BASE = "https://barnes-ngb.github.io/block-muncher/preview/";
const PREVIEW_URL_PATTERN =
  /^https:\/\/barnes-ngb\.github\.io\/block-muncher\/preview\/\?commit=([0-9a-f]{40})&sha256=([0-9a-f]{64})$/;

/** Build the canonical preview address. Throws on a malformed token. */
export function buildPreviewUrl(commit: string, sha256: string): string {
  if (!/^[0-9a-f]{40}$/.test(commit) || !/^[0-9a-f]{64}$/.test(sha256)) {
    throw new Error("bad preview tokens");
  }
  return `${PREVIEW_URL_BASE}?commit=${commit}&sha256=${sha256}`;
}

/** The two tokens of a canonical preview address, or null. */
export function parsePreviewUrl(url: unknown): { commit: string; sha256: string } | null {
  if (typeof url !== "string") return null;
  const m = PREVIEW_URL_PATTERN.exec(url);
  return m ? { commit: m[1], sha256: m[2] } : null;
}

export function isPreviewUrl(url: unknown): url is string {
  return parsePreviewUrl(url) !== null;
}

// ── The wire shape: what the callable answers, defined once ─────────────────

export interface AskLines {
  want: string;
  how: string;
}

export interface AskView {
  requestId: string;
  /** The child this answer is about. The tablet refuses an answer about anyone else. */
  childId: string;
  state: AskUiState;
  /** A fixed sentence from `ASK_STATE_LINES`. */
  line: string;
  /** May the child tap a Send / Try again / Check again button? */
  canSend: boolean;
  /** The child's own words. Private; shown back only to them. */
  originals: AskLines | null;
  /** The confirmed public lines. A separate field from `originals`. */
  publicLines: AskLines | null;
  /** The canonical public issue page, built from a derived number. */
  issueUrl: string | null;
  /** Exactly one verified preview, only when `state` is `ready`. */
  previewUrl: string | null;
}

export type AskResponse =
  | { ok: true; view: AskView | null; enrollment?: { grantId: string; childId: string } }
  | {
      ok: false;
      code: AskErrorCode;
      message: string;
      problems?: { want?: PublicTextProblem; how?: PublicTextProblem };
      view?: AskView | null;
    };
