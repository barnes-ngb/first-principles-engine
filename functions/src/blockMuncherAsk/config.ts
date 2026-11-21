// ── Block Muncher "Ask for a change": fixed facts and server configuration ───
//
// Everything that decides WHERE this feature talks, and to WHOM, is here and is
// either a constant or read from NON-SECRET server configuration. Nothing is read
// from the request, so a client can never choose a host, a repository, a label
// or an account.
//
// The feature is OFF unless every configuration value is present and valid
// (`readBlockMuncherConfig` returns `null`), and the secret is separate.

/** The public game repository. Fixed: its Pages site is the game's own link. */
export const BLOCK_MUNCHER_REPO = "barnes-ngb/block-muncher";
/** Fixed Pages origin; the path is the configured, validated template. */
export const PAGES_ORIGIN = "https://barnes-ngb.github.io";
export const RAW_ORIGIN = "https://raw.githubusercontent.com";
export const API_ORIGIN = "https://api.github.com";
export const ISSUES_WEB_BASE = `https://github.com/${BLOCK_MUNCHER_REPO}/issues`;

/** The one label that starts a build. Applied once; never removed or reapplied. */
export const KID_REQUEST_LABEL = "kid-request";

/** The only author whose result comment is believed. */
export const TRUSTED_RESULT_AUTHOR = { login: "github-actions[bot]", id: 41898282 } as const;

/** Name of the secret holding the Issues-only bot token. */
export const BOT_TOKEN_SECRET_NAME = "BLOCK_MUNCHER_GITHUB_TOKEN";

export const HOUR_MS = 3_600_000;
export const ROLLING_WEEK_MS = 7 * 24 * HOUR_MS;
/** New requests the server admits per owner per rolling week. */
export const WEEKLY_ADMISSIONS = 15;
/** The game's own cap on public build starts per rolling week. */
export const PUBLIC_BUILD_START_CAP = 5;
/** Largest published binary the server will hash. */
export const RAW_MAX_BYTES = 4 * 1024 * 1024;
/** How long an unfinished side effect is presumed still in flight elsewhere. */
export const LEASE_MS = 90_000;
/** Least gap between two polls of GitHub for one request. */
export const POLL_MIN_MS = 10_000;
/** How long a labelled request may wait for a result before it is called unfinished. */
export const BUILD_WAIT_MS = 3 * HOUR_MS;
/** How far back an issue lookup starts, before the create began. */
export const LOOKUP_SLACK_MS = 10 * 60_000;

export interface BlockMuncherConfig {
  botLogin: string;
  botId: number;
  /** Workflow file whose runs are counted against the public build cap. */
  workflowFile: string;
  baseBranch: string;
  /** e.g. `kid-request/issue-{issue}` */
  branchTemplate: string;
  /** Repo-relative path of the published binary, e.g. `previews/{sha}/game.bin` */
  rawPathTemplate: string;
  /** Pages path of the preview, under `/block-muncher/`, containing `{sha}` */
  pagesPathTemplate: string;
}

const PLACEHOLDER = /\{([a-z]+)\}/g;
const TEMPLATE_CHARS = /^[A-Za-z0-9._/{}-]{1,160}$/;

function templateOk(
  template: string,
  allowed: readonly string[],
  required: readonly string[],
): boolean {
  if (!TEMPLATE_CHARS.test(template) || template.includes("..") || template.includes("//")) {
    return false;
  }
  const used = [...template.matchAll(PLACEHOLDER)].map((m) => m[1]);
  // Every brace must belong to a known placeholder.
  if (template.replace(PLACEHOLDER, "").match(/[{}]/)) return false;
  if (used.some((name) => !allowed.includes(name))) return false;
  return required.every((name) => used.includes(name));
}

/** Parse the non-secret environment. `null` means: the feature is disabled. */
export function readBlockMuncherConfig(
  env: Readonly<Record<string, string | undefined>>,
): BlockMuncherConfig | null {
  const botLogin = env.BLOCK_MUNCHER_BOT_LOGIN?.trim() ?? "";
  const botId = Number(env.BLOCK_MUNCHER_BOT_ID);
  const workflowFile = env.BLOCK_MUNCHER_WORKFLOW_FILE?.trim() ?? "";
  const baseBranch = env.BLOCK_MUNCHER_BASE_BRANCH?.trim() ?? "";
  const branchTemplate = env.BLOCK_MUNCHER_BRANCH_TEMPLATE?.trim() ?? "";
  const rawPathTemplate = env.BLOCK_MUNCHER_RAW_PATH_TEMPLATE?.trim() ?? "";
  const pagesPathTemplate = env.BLOCK_MUNCHER_PAGES_PATH_TEMPLATE?.trim() ?? "";

  if (!/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/.test(botLogin)) return null;
  // The trusted result author is a different identity from the filing bot.
  if (botLogin.toLowerCase() === "github-actions") return null;
  if (!Number.isSafeInteger(botId) || botId <= 0) return null;
  if (!/^[A-Za-z0-9._-]{1,80}\.ya?ml$/.test(workflowFile)) return null;
  if (!/^[A-Za-z0-9._/-]{1,60}$/.test(baseBranch) || baseBranch.includes("..")) return null;
  if (!templateOk(branchTemplate, ["issue"], ["issue"])) return null;
  if (rawPathTemplate.startsWith("/")) return null;
  if (!templateOk(rawPathTemplate, ["sha", "pr", "issue"], ["sha"])) return null;
  if (!pagesPathTemplate.startsWith("/block-muncher/")) return null;
  if (!templateOk(pagesPathTemplate, ["sha", "pr", "issue"], ["sha"])) return null;

  return {
    botLogin,
    botId,
    workflowFile,
    baseBranch,
    branchTemplate,
    rawPathTemplate,
    pagesPathTemplate,
  };
}

export interface TemplateValues {
  issue?: number;
  pr?: number;
  sha?: string;
}

/** Fill a validated template. Throws if a value is missing or malformed. */
export function expandTemplate(template: string, values: TemplateValues): string {
  return template.replace(PLACEHOLDER, (_whole, name: string) => {
    if (name === "sha") {
      if (!values.sha || !/^[0-9a-f]{40}$/.test(values.sha)) throw new Error("bad sha");
      return values.sha;
    }
    const n = name === "issue" ? values.issue : name === "pr" ? values.pr : undefined;
    if (!Number.isSafeInteger(n) || (n as number) <= 0) throw new Error("bad number");
    return String(n);
  });
}
