# Emberwatch private tablet trial · FEAT-254

This isolated page offers the existing Emberwatch village to the one child in a temporary family grant. Hosting, provisioning, independent checks and tablet feedback are separate steps. The regular app and earlier demonstrations have no link to this entry.

## Play and save

1. Open the private HTTPS preview in the Chrome profile the child will use. A parent signs in with the existing family email and password, enters the one-time pairing code and taps **Pair this tablet**. Keep the same browser profile and URL. Avoid Incognito.
2. Tap **Start my village** or **Continue my village**. Tap logs and build the gate. **Try a rule** affects practice until Apply. Spoken hints use an installed local English voice if available.
3. Pause and choose **Save & leave**. Wait for **Saved to your account**. If interrupted, reopen in the same browser, retry verification if needed and use **Sync to account** or **Retry**. A failed connection can close play. Checkpoints stay in this browser until explicitly confirmed. Clearing browser data can lose unsent work and pairing.
4. If two copies differ, compare them. Keeping this device’s village sends a new revision. The other copy stays in the resolving browser’s archive with no restore screen. **Sign out** leaves the device paired for the next family sign-in. Contact the operator to revoke or replace a lost browser.

## Build scope

With dependencies installed, provide only the Firebase web app values through the build environment (VITE_FIREBASE_API_KEY, VITE_FIREBASE_APP_ID and VITE_FIREBASE_PROJECT_ID). Use project barneshome-3dfbb, Hosting site first-principles-engine. Run `node node_modules/vite/bin/vite.js build --config vite.emberwatch-trial.mjs`. The build replaces dist-emberwatch-trial. Serve only that directory on the approved seven-day preview channel. The entry excludes the regular public directory and .env files. Keep the access code, family identifiers and operator credentials out of inputs, URLs and logs. Run `node node_modules/vitest/vitest.mjs run dev/emberwatch` for focused coverage. Use disposable data for independent browser checks.

## Access and retention

The operator verifies the exact child and existing enabled settings/buildStudio_{childId} under families/{uid}. Grant only that child at settings/emberwatchTrial. Require exactly schema (1), familyId (authenticated UID), childId, enabled (true), expiresAtMs (absolute UTC epoch milliseconds at or before the preview’s end), codeHash and deviceHash. Start with deviceHash null and codeHash equal to the lowercase SHA-256 hex digest of 26 independently random characters from ABCDEFGHJKLMNPQRSTUVWXYZ23456789. Normalize by removing spaces and hyphens and uppercasing before hashing.

Pairing consumes the code transactionally, replacing codeHash with null and setting deviceHash to the SHA-256 hex digest of a random 32-byte secret encoded as lowercase hex. Only this browser origin and profile stores the raw secret. A lost acknowledgment can be retried without entering the code again. To revoke, disable the grant. A replacement requires a newly authorized code and reset deviceHash.

Fresh server checks gate entry and return to the foreground. Listeners close play on revocation or cache fallback. Periodic reads check every 30 seconds with a 10-second timeout. Save transactions recheck both documents, the bound identity and the expiry. Expiry uses the client clock. Existing rules enforce family ownership. The family login still has direct access to family records. Pairing and child selection are client controls, and copied browser storage can transfer the pairing. Use a trusted profile.

The [account store](ACCOUNT.md) retains families/{uid}/emberwatchWorlds/{childId} and each operations/{id} snapshot after expiry or revocation. There is no automatic cleanup, preview import, school credit or migration. Sign out and complete sync before the channel expires. Future access and any cleanup require separate decisions.
