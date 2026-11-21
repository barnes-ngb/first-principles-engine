// ── The "Ask for a change" callable ──────────────────────────────────────────
//
// A real Firebase callable, kept thin: it proves the caller is a signed-in email
// user, builds the dependencies, and hands everything else to `handleAsk`. The
// deployment gets the feature only when BOTH the non-secret configuration
// (`readBlockMuncherConfig`: bot login and id, App id, installation id) and the
// `BLOCK_MUNCHER_APP_PRIVATE_KEY` secret exist; with either missing the answer is
// the fixed "not turned on" sentence and no network or Firestore work is done.
//
// Production credentials are GitHub App installation tokens (`githubApp.ts`): a
// short RS256 App JWT from the server-only key is exchanged, at the one fixed API
// endpoint, for a token scoped to the repository `block-muncher` with Issues
// write only. The token is reused until shortly before the expiry GitHub
// returned. No permanent token exists anywhere.
//
// Nothing here mints, lists or edits an enrolment grant. Grants are written by an
// operator with the Admin SDK (see docs/BLOCK_MUNCHER_ASK.md) — there is
// deliberately no callable, and no screen, that can.

import { createHash } from "node:crypto";

import { getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onCall } from "firebase-functions/v2/https";

import { requireEmailAuth } from "../ai/authGuard.js";
import { APP_PRIVATE_KEY_SECRET_NAME, readBlockMuncherConfig } from "./config.js";
import { createInstallationTokenProvider } from "./githubApp.js";
import { createGitHubPort } from "./githubPort.js";
import { newMarker } from "./ids.js";
import { handleAsk, type AskResponse, type Db } from "./service.js";

const appPrivateKey = defineSecret(APP_PRIVATE_KEY_SECRET_NAME);

// One token provider per warm instance, so a token is reused across calls until
// shortly before it expires. Keyed by a digest of what it was built from, so a
// changed key or installation never reuses a token for the old one.
let provider: { key: string; getToken: () => Promise<string> } | null = null;

function tokenProviderFor(appId: string, installationId: string, privateKey: string) {
  const key = createHash("sha256").update(`${appId}\u0000${installationId}\u0000${privateKey}`).digest("hex");
  if (!provider || provider.key !== key) {
    provider = { key, getToken: createInstallationTokenProvider({ appId, installationId, privateKey }) };
  }
  return provider.getToken;
}

export const blockMuncherAsk = onCall(
  { secrets: [appPrivateKey], timeoutSeconds: 60, maxInstances: 5 },
  async (request): Promise<AskResponse> => {
    const { uid } = requireEmailAuth(request);
    const config = readBlockMuncherConfig(process.env);
    let privateKey = "";
    try {
      privateKey = appPrivateKey.value();
    } catch {
      privateKey = "";
    }
    const gh =
      config && privateKey
        ? createGitHubPort({
            getToken: tokenProviderFor(config.appId, config.installationId, privateKey),
            botLogin: config.botLogin,
          })
        : null;
    return handleAsk(
      {
        db: getFirestore() as unknown as Db,
        gh,
        config: gh ? config : null,
        now: () => Date.now(),
        newMarker,
      },
      uid,
      request.data,
    );
  },
);
