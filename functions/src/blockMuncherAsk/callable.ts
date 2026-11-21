// ── The "Ask for a change" callable ──────────────────────────────────────────
//
// A real Firebase callable, kept thin: it proves the caller is a signed-in email
// user, builds the dependencies, and hands everything else to `handleAsk`. The
// deployment gets the feature only when BOTH the non-secret configuration
// (`readBlockMuncherConfig`) and the `BLOCK_MUNCHER_GITHUB_TOKEN` secret exist;
// with either missing the answer is the fixed "not turned on" sentence and no
// network or Firestore work is done.
//
// Nothing here mints, lists or edits an enrolment grant. Grants are written by an
// operator with the Admin SDK (see docs/BLOCK_MUNCHER_ASK_OPERATOR.md) — there is
// deliberately no callable, and no screen, that can.

import { getFirestore } from "firebase-admin/firestore";
import { defineSecret } from "firebase-functions/params";
import { onCall } from "firebase-functions/v2/https";

import { requireEmailAuth } from "../ai/authGuard.js";
import { readBlockMuncherConfig, BOT_TOKEN_SECRET_NAME } from "./config.js";
import { createGitHubPort } from "./githubPort.js";
import { newMarker } from "./ids.js";
import { handleAsk, type AskResponse, type Db } from "./service.js";

const botToken = defineSecret(BOT_TOKEN_SECRET_NAME);

export const blockMuncherAsk = onCall(
  { secrets: [botToken], timeoutSeconds: 60, maxInstances: 5 },
  async (request): Promise<AskResponse> => {
    const { uid } = requireEmailAuth(request);
    const config = readBlockMuncherConfig(process.env);
    let token = "";
    try {
      token = botToken.value();
    } catch {
      token = "";
    }
    const gh =
      config && token
        ? createGitHubPort({ token, botLogin: config.botLogin, workflowFile: config.workflowFile })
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
