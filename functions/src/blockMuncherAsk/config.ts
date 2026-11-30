// ── Block Muncher "Ask for a change": fixed facts and server configuration ───
//
// Everything that decides WHERE this feature talks, and to WHOM, is here and is
// either a constant or read from NON-SECRET server configuration. Nothing is read
// from the request, so a client can never choose a host, a repository, a label
// or an account.
//
// The game's public contract is FIXED (verified at the game default-branch commit
// 28ef35d4a567db0d24b088bdb4d7b3e5f967765f): its repository, workflow file, base
// branch, branch name, result-comment shape, Raw path and Pages preview address
// are constants here, not configuration. Only the filing identity — which GitHub
// App, which installation, and the bot account it files as — is configured.
//
// The feature is OFF unless every configuration value is present and valid
// (`readBlockMuncherConfig` returns `null`), and the App private key is a
// separate secret.

/** The public game repository. Fixed: its Pages site is the game's own link. */
export const BLOCK_MUNCHER_REPO = "barnes-ngb/block-muncher";
/** The repository's short name, as the installation-token request scopes it. */
export const BLOCK_MUNCHER_REPO_NAME = "block-muncher";
export const PAGES_ORIGIN = "https://barnes-ngb.github.io";
export const RAW_ORIGIN = "https://raw.githubusercontent.com";
export const API_ORIGIN = "https://api.github.com";
export const WEB_ORIGIN = "https://github.com";
export const ISSUES_WEB_BASE = `${WEB_ORIGIN}/${BLOCK_MUNCHER_REPO}/issues`;
export const PULLS_WEB_BASE = `${WEB_ORIGIN}/${BLOCK_MUNCHER_REPO}/pull`;

/** The game's public workflow whose runs count against the build cap. */
export const WORKFLOW_FILE = "block-muncher-claude-pilot.yml";
/** The branch the game's pull requests target. */
export const BASE_BRANCH = "master";
/** The pull request branch for one issue. */
export const branchForIssue = (issue: number): string => {
  if (!Number.isSafeInteger(issue) || issue <= 0) throw new Error("bad issue");
  return `claude/kid-request-issue-${issue}`;
};

/** The one label that starts a build. Applied once; never removed or reapplied. */
export const KID_REQUEST_LABEL = "kid-request";

/**
 * The only author whose result comment is believed: the game workflow's own
 * Actions identity. Distinct from the app's filing bot, which is configured.
 */
export const TRUSTED_RESULT_AUTHOR = {
  login: "github-actions[bot]",
  id: 41898282,
  type: "Bot",
} as const;

/** Name of the secret holding the GitHub App's private key (PEM). Server only. */
export const APP_PRIVATE_KEY_SECRET_NAME = "BLOCK_MUNCHER_APP_PRIVATE_KEY";

export const HOUR_MS = 3_600_000;
export const DAY_MS = 24 * HOUR_MS;
export const ROLLING_WEEK_MS = 7 * DAY_MS;
/**
 * How far back the workflow's runs are counted. The hosted workflow's own hard cap
 * is five actual model starts in seven days, and it looks back one extra day when
 * it counts runs by creation time. Counting EVERY run over those eight days is
 * the conservative reading available from the public run list alone: it can hold
 * an idea a little early (a run that never reached the model still counts), and it
 * can never let one through that the workflow would refuse.
 */
export const CAPACITY_LOOKBACK_MS = 8 * DAY_MS;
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
/** How long a Ready answer may be served without looking at the pull request again. */
export const READY_FRESH_MS = 60_000;
/** How long a labelled request may wait for a result before it is called unfinished. */
export const BUILD_WAIT_MS = 3 * HOUR_MS;
/** How far back an issue lookup starts, before the create began. */
export const LOOKUP_SLACK_MS = 10 * 60_000;

export interface BlockMuncherConfig {
  /** The filing bot's exact login (a GitHub App's is `<slug>[bot]`). */
  botLogin: string;
  /** Its exact numeric user id. */
  botId: number;
  retryEnabled?: boolean;
  /** The GitHub App's id. */
  appId: string;
  /** The App's installation id on the game repository. */
  installationId: string;
}

// An App's bot account is `<slug>[bot]`; the suffix is optional so a plain
// machine-user login is still expressible.
const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})(?:\[bot\])?$/;
const NUMERIC_ID = /^[1-9][0-9]{0,17}$/;

/** Parse the non-secret environment. `null` means: the feature is disabled. */
export function readBlockMuncherConfig(
  env: Readonly<Record<string, string | undefined>>,
): BlockMuncherConfig | null {
  const botLogin = env.BLOCK_MUNCHER_BOT_LOGIN?.trim() ?? "";
  const botIdText = env.BLOCK_MUNCHER_BOT_ID?.trim() ?? "";
  const appId = env.BLOCK_MUNCHER_APP_ID?.trim() ?? "";
  const installationId = env.BLOCK_MUNCHER_INSTALLATION_ID?.trim() ?? "";

  if (!LOGIN.test(botLogin)) return null;
  if (!NUMERIC_ID.test(botIdText)) return null;
  const botId = Number(botIdText);
  if (!Number.isSafeInteger(botId)) return null;
  // The result author is a different identity from the filing bot.
  if (
    botLogin.toLowerCase() === TRUSTED_RESULT_AUTHOR.login ||
    botLogin.toLowerCase() === "github-actions" ||
    botId === TRUSTED_RESULT_AUTHOR.id
  ) {
    return null;
  }
  if (!NUMERIC_ID.test(appId) || !NUMERIC_ID.test(installationId)) return null;

  return { botLogin, botId, appId, installationId,
    ...(env.BLOCK_MUNCHER_RETRY_ENABLED === "true" ? { retryEnabled: true } : {}),
  };
}
