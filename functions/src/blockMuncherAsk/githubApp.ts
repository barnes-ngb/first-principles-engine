// ── GitHub App installation tokens for "Ask for a change" ────────────────────
//
// The production adapter. The filing bot is a GitHub App; nothing permanent is
// stored. Per use this module:
//
//   1. signs a SHORT-lived (five-minute) RS256 App JWT with the server-only
//      private key (a Cloud Function secret — never configuration, never logged);
//   2. exchanges it, at the one fixed API endpoint, for an installation token
//      scoped EXPLICITLY to the repository `block-muncher` with `issues: write`
//      and nothing else;
//   3. checks the answer says exactly that (the repository, the one permission),
//      and keeps the token only until shortly before the expiry GitHub returned.
//
// Everything that can go wrong — a bad key, a refused exchange, a redirect, a
// timeout, an unreadable or over-broad answer — is the ONE fixed `AppAuthError`
// with a fixed sentence, never text from a lower layer.
//
// ── Not a way to repeat a public write ──────────────────────────────────────
// This only hands out a credential. It is called before a request is sent, and a
// failure here means no request was made. Nothing in this module (or the port
// that calls it) re-sends a request with a fresher token: a token fetched after a
// side effect's lease began never allows an ambiguous public operation to run
// twice — reconciliation reads, it does not write.

import { createSign } from "node:crypto";

import { API_ORIGIN, BLOCK_MUNCHER_REPO, BLOCK_MUNCHER_REPO_NAME } from "./config.js";

export class AppAuthError extends Error {
  constructor() {
    super("github app authentication failed");
    this.name = "AppAuthError";
  }
}

type FetchLike = (url: string, init?: Record<string, unknown>) => Promise<Response>;

export interface InstallationTokenOptions {
  appId: string;
  installationId: string;
  /** The App's private key, PEM. Server-only. */
  privateKey: string;
  fetchImpl?: FetchLike;
  now?: () => number;
}

/** How long the App JWT lives. GitHub allows ten minutes; this asks for far less. */
const JWT_LIFETIME_S = 300;
/** The JWT's `iat` is set slightly in the past to forgive clock drift. */
const JWT_BACKDATE_S = 30;
/** A cached token is dropped this long before the expiry GitHub returned. */
export const TOKEN_REFRESH_MARGIN_MS = 2 * 60_000;
const EXCHANGE_TIMEOUT_MS = 12_000;

const b64url = (input: Buffer | string): string =>
  Buffer.from(input).toString("base64url");

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** A PEM held in a secret may have its newlines written as the two characters `\n`. */
export const normalizePem = (raw: string): string => raw.replace(/\\n/g, "\n").trim();

/** Sign the short App JWT. Throws on an unusable key. */
export function signAppJwt(appId: string, privateKeyPem: string, nowMs: number): string {
  const iat = Math.floor(nowMs / 1000) - JWT_BACKDATE_S;
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = b64url(JSON.stringify({ iat, exp: iat + JWT_BACKDATE_S + JWT_LIFETIME_S, iss: appId }));
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  signer.end();
  return `${header}.${payload}.${signer.sign(normalizePem(privateKeyPem)).toString("base64url")}`;
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function"
    ? AbortSignal.timeout(ms)
    : undefined;
}

/**
 * Does the exchange answer grant exactly what was asked? `metadata: read` is the
 * implicit floor every installation token carries and is allowed; any other
 * permission, or any other repository, is refused.
 */
function grantIsExactlyIssuesWrite(json: Record<string, unknown>): boolean {
  const permissions = json.permissions;
  if (!isRecord(permissions) || permissions.issues !== "write") return false;
  for (const [name, level] of Object.entries(permissions)) {
    if (name === "issues") continue;
    if (name === "metadata" && level === "read") continue;
    return false;
  }
  const repos = json.repositories;
  if (json.repository_selection !== "selected" || !Array.isArray(repos) || repos.length !== 1) return false;
  const repo = repos[0];
  return (
    isRecord(repo) &&
    repo.name === BLOCK_MUNCHER_REPO_NAME &&
    (repo.full_name === undefined || repo.full_name === BLOCK_MUNCHER_REPO)
  );
}

/**
 * A function that yields a valid installation token, exchanging only when it has
 * none that is good for at least the refresh margin. Concurrent callers share one
 * exchange.
 */
export function createInstallationTokenProvider(options: InstallationTokenOptions): () => Promise<string> {
  const fetchImpl: FetchLike = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const now = options.now ?? (() => Date.now());
  let cached: { token: string; expiresAtMs: number } | null = null;
  let inflight: Promise<string> | null = null;

  const exchange = async (): Promise<string> => {
    const started = now();
    let jwt: string;
    try {
      jwt = signAppJwt(options.appId, options.privateKey, started);
    } catch {
      throw new AppAuthError();
    }
    let res: Response;
    try {
      res = await fetchImpl(
        `${API_ORIGIN}/app/installations/${encodeURIComponent(options.installationId)}/access_tokens`,
        {
          method: "POST",
          redirect: "manual",
          signal: timeoutSignal(EXCHANGE_TIMEOUT_MS),
          headers: {
            Authorization: `Bearer ${jwt}`,
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            "User-Agent": "first-principles-engine-block-muncher-ask",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            repositories: [BLOCK_MUNCHER_REPO_NAME],
            permissions: { issues: "write" },
          }),
        },
      );
    } catch {
      throw new AppAuthError();
    }
    // A redirect is a failure, as is anything but the documented 201.
    if (res.status !== 201) throw new AppAuthError();
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      throw new AppAuthError();
    }
    if (!isRecord(json) || typeof json.token !== "string" || json.token.length < 8 || json.token.length > 1000) {
      throw new AppAuthError();
    }
    const expiresAtMs = typeof json.expires_at === "string" ? Date.parse(json.expires_at) : NaN;
    if (!Number.isFinite(expiresAtMs) || expiresAtMs - now() <= TOKEN_REFRESH_MARGIN_MS) {
      throw new AppAuthError();
    }
    if (!grantIsExactlyIssuesWrite(json)) throw new AppAuthError();
    cached = { token: json.token, expiresAtMs };
    return json.token;
  };

  return async () => {
    if (cached && cached.expiresAtMs - now() > TOKEN_REFRESH_MARGIN_MS) return cached.token;
    if (!inflight) {
      inflight = exchange().finally(() => {
        inflight = null;
      });
    }
    return inflight;
  };
}
