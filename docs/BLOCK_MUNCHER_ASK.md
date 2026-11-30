# Block Muncher — "Ask for a change" (LOCAL-VISION-005 C / LOCAL-VISION-007 slice 5)

**Status: verified in synthetic staging. Ask is off by default.**
The staged Ask card filed one synthetic issue through the scoped GitHub App. The game workflow built the
exact 80-second preview. Independent browser verification confirmed playback, reload, and the matching
Today link. Lincoln tablet enrollment and deployment are separate from this app source change.
[Staging issue and preview](https://github.com/barnes-ngb/block-muncher/issues/21).

This note is the operator's reference and the record of exactly what this slice does and
does not do.

## What it is

A feature-gated **Ask for a change** control on the existing Block Muncher card (beside
**Play**, which is untouched). A child on an **enrolled tablet** answers two fixed
questions — *What do you want to change?* and *How will you know it worked?* — typed or
dictated with the browser's own dictation (the browser's speech recognition — this app records
no audio and only the resulting **text** is passed to this app's endpoint; it does **not**
claim the recognition stays on the device, because the browser may use its vendor's
service). A review step shows
**exactly** the two public lines, says that everyone can read them, and only an explicit
**Send to public GitHub** files one issue on the public game repository. The app then
applies the one `kid-request` label, waits for the game's own workflow to report a result,
verifies it, and shows exactly one verified preview link on the card and on the child's
Today page.

It writes no hours, mastery, usage or learning record. It changes no rule, index,
migration, game, game workflow or auth/profile default.

## Switches (both off by default)

| Switch | Where | Off means |
| --- | --- | --- |
| `VITE_BLOCK_MUNCHER_ASK=true` | **build-time**, the app | the card and the Today card render nothing, read nothing, call nothing |
| server configuration + secret | the Cloud Function | the callable answers a fixed "not turned on" sentence and does no work |

Server configuration is **non-secret** environment (a `functions/.env` file or the
deployment's environment). **Every** value must be present and valid, or the feature is
disabled (`readBlockMuncherConfig` returns `null`). Only the *filing identity* is
configured — the game's public contract is fixed in code (see below):

| Variable | Meaning |
| --- | --- |
| `BLOCK_MUNCHER_BOT_LOGIN` | the filing bot's exact login — for a GitHub App, `<slug>[bot]` (never `github-actions[bot]`) |
| `BLOCK_MUNCHER_BOT_ID` | its exact numeric GitHub user id (never the game workflow's `41898282`) |
| `BLOCK_MUNCHER_APP_ID` | the GitHub App's numeric id |
| `BLOCK_MUNCHER_INSTALLATION_ID` | the App's installation id on `barnes-ngb/block-muncher` |

The first Functions deployment that includes this callable needs a Secret Manager value bound for its declared secret. App source merge and local staging do not provision a production secret or enroll a tablet.

The secret is `BLOCK_MUNCHER_APP_PRIVATE_KEY` — the App's private key (PEM; newlines may be
stored as `\n`). It is **server-only**, a separate Cloud Function secret, never
configuration and never logged. There is **no permanent install token**: the callable
exchanges per use (`functions/src/blockMuncherAsk/githubApp.ts`):

1. sign a five-minute RS256 App JWT with the key;
2. `POST https://api.github.com/app/installations/<id>/access_tokens` (the one fixed
   endpoint, redirects refused) asking for `repositories: ["block-muncher"]` and
   `permissions: { issues: "write" }` — nothing else;
3. check the answer grants exactly that (one selected repository `block-muncher`, `issues:
   write`, at most the implicit `metadata: read`), and reuse the token only until two
   minutes before the `expires_at` GitHub returned.

Any failure is one fixed generic error. The App must be installed with **Issues: write**
on that one repository only. The Issues token is sent **only** to the Issues endpoints
(create, label, issue/event/comment/marker reads). The Pulls and Actions endpoints and the
Raw fetch are public and are read **anonymously** — no `Authorization` header — so the
token never reaches them (a test pins the headers). A failed token exchange is "nothing was
sent"; nothing in the app ever re-sends a write with a fresher token, so a token obtained
after a side effect's lease began can never cause an ambiguous operation to run twice.

### The game contract is fixed in code

Verified at the game default-branch commit `28ef35d4a567db0d24b088bdb4d7b3e5f967765f`
(constants in `config.ts` / `contract.ts`; nothing configurable, nothing the browser sends
can change them):

| Fact | Value |
| --- | --- |
| Repository | `barnes-ngb/block-muncher` |
| Workflow file (run counts) | `block-muncher-claude-pilot.yml` |
| Pull request base | `master` |
| Pull request branch for issue *n* | `claude/kid-request-issue-<n>` (head repo = the same repository) |
| Result author | `github-actions[bot]`, user id `41898282`, type `Bot` |
| Label | `kid-request` |
| Binary | `https://raw.githubusercontent.com/barnes-ngb/block-muncher/<commit>/assets/js/binary.js` |
| Preview | `https://barnes-ngb.github.io/block-muncher/preview/?commit=<40 hex>&sha256=<64 hex>` |

## Enrolment: who may ask

The Firebase uid is a **family**, and the role/profile picker is `localStorage` — neither
proves which child or parent is holding the tablet. So the entitlement is deliberately
narrow: **a staff-enrolled browser.** A single shared device still cannot prove who is
physically holding it; this feature does not pretend otherwise.

### Grant document (Admin SDK only — there is **no** callable or UI that mints one)

Collection `blockMuncherAskGrants`, document id = `sha256("bm-ask-code\0" + code)` as
lowercase hex. The collection is top-level and not named in `firestore.rules`, so the
existing global deny makes it Admin-only. (A test reads the rules file and asserts both.)

```jsonc
{
  "schema": 1,
  "codeHash": "<same as the document id>",
  "familyId": "<the family's Firebase uid>",
  "childId": "<canonical child document id>",
  "expiresAtMs": 0,            // epoch ms; denies at and after this instant
  "denyTerms": ["<name>"],     // extra words that may never be public (letters, 3–30)
  "revokedAtMs": null,         // set to epoch ms to revoke
  "deviceHash": null,          // filled by redemption
  "redeemedAtMs": null         // filled by redemption
}
```

Generate `code` as at least 32 characters from `[A-Za-z0-9_-]` with a cryptographic
generator (e.g. 32 random bytes, base64url). Store only the hash. The two child names the
app knows (`lincoln`, `london`) are always denied; `denyTerms` adds family-specific words.

Operator sketch (local/staging; fill the placeholders yourself — no live ids are in this
repo):

```ts
const code = randomBytes(32).toString('base64url')
const id = createHash('sha256').update(`bm-ask-code\u0000${code}`).digest('hex')
await getFirestore().doc(`blockMuncherAskGrants/${id}`).set({
  schema: 1, codeHash: id, familyId: '<FAMILY_UID>', childId: '<CHILD_DOC_ID>',
  expiresAtMs: Date.now() + 30 * 24 * 3_600_000, denyTerms: [],
  revokedAtMs: null, deviceHash: null, redeemedAtMs: null,
})
// hand `code` to the person enrolling the tablet; it is never shown again
```

### Redemption (once, from the tablet)

A grown-up taps **Set up asking (grown-up)** and types the code. The browser first makes a
fresh 256-bit device credential and **saves it**, then calls `redeem`. The server hashes the
credential into `deviceHash` in a transaction. Repeating the same redemption with the same
credential (after a lost answer) succeeds again; a **different device, family, child or
code is denied.** The code is never stored on the tablet.

### Revoke

Set `revokedAtMs` to the current epoch ms on the grant document (or delete it). The very
next call from that tablet — load, save, submit, status or retry — is denied, and the tablet
clears its enrolment and says so. An `expiresAtMs` in the past does the same. Requests
already filed remain in the private records.

## Server authority

One callable, `blockMuncherAsk` (`functions/src/blockMuncherAsk/callable.ts`), thin over
`handleAsk` (`service.ts`). For **every** operation it requires a signed-in Firebase **email**
user, a grant that exists, belongs to that uid, is not revoked or expired, and a device
credential matching `deviceHash` (constant-time compare). The owner (family + child) and the
id namespace come from the **grant**, never from the request. Status and retry enforce the
same scope: a request id is only ever looked up inside its own owner's namespace, so another
child's id is simply "not found".

Private records (all top-level, Admin-only): `blockMuncherAskGrants/{codeHash}`,
`blockMuncherAskOwners/{ownerId}` (the owner's current idea + weekly admissions),
`blockMuncherAskRequests/{ownerId}_{requestId}` (the idea: private originals; the immutable
confirmed public lines; opaque marker; issue number; phase; verified result).

### Limits

* **One active idea** per owner (in flight = creating/bound/labelling/building/build-held).
* **15 new ideas per rolling week**, admitted server-side, per owner.
* **The game's public cap:** the hosted workflow's own hard cap is five *actual model
  starts* in seven days, and it counts by run creation time with **one extra day of
  lookback**. The public run list cannot say which runs reached the model, so before *each*
  of the two GitHub side effects (filing, labelling) the server counts **every** run of
  `block-muncher-claude-pilot.yml` created in the last **eight days**: the list must be
  complete, under five, with nothing queued/pending (a new start can replace a pending
  run). Anything unreadable is treated as **no room**. This is deliberately conservative and
  honest about it: *a run that never started the model still counts, so an idea can be held
  a little early* — it can never be waved through when the workflow would refuse it.
  An idea with no room is **held privately** with its confirmed words and sent only when the
  child taps again once there is room.
* The **15 new requests per rolling week** admission count is separate and unchanged.
* **Authority:** the server-side reservation (a compare-and-set on the private record) is
  the backstop for two app tabs racing each other. The **hosted workflow remains the
  authoritative limit** against an external maintainer applying the label at the same time
  — this app cannot see or stop that, and an idea started that way may simply not build.

## Filing and the ambiguity rule

Order, per idea: *confirm & admit* (transaction) → *prove capacity* → **reserve**
(compare-and-set `confirmed|held|create-failed → creating-issue`; exactly one caller wins)
→ **one POST** → *record the issue number* (transaction) → *prove capacity* → **reserve the
label** → **one label call** → *record*. No GitHub call is ever inside a transaction.

* The public issue contains only: a fixed title carrying the marker's tail, the two prompts,
  the two confirmed lines, and `Request: bmask-<24 hex>`. No names, ids, timestamps, client
  data, document paths, history, secrets or recordings.
* A POST whose answer is lost **never** triggers a second POST. After a 90 s lease the next
  status/retry looks for the marker on an issue **the bot** filed and accepts it only if
  title, body, author login, numeric id **and** type `Bot` match exactly. Nothing found — or an unreadable
  lookup — leaves the idea "checking" and sends nothing. (A POST the process died during is
  therefore never silently repeated; it needs an operator to look. That is the fail-closed
  price of the rule, accepted deliberately.)
* Which write failures are **safe to retry** (the same rule for the issue and the label):
  only an **explicit pre-write refusal** — a listed 4xx status (400, 401, 403, 404, 410, 422,
  429) that carries GitHub's JSON `{ "message": … }` error body — or a write that was never
  sent because the installation token could not be obtained. Everything else is
  **permanently ambiguous until reconciled**: a timeout, transport loss, redirect, 5xx,
  408, an unreadable success body, an unlisted 4xx, a 4xx without GitHub's error body. Only an
  explicit **Try again** for a definitely-refused filing posts a second time.
* The label is applied once. If its answer is lost the record is marked
  label-ambiguous **permanently** and the server reads the issue's labels **and** event
  history (the workflow may already have consumed it). Only a **successful read that proves
  it** moves the idea on: the label present, or one trusted `labeled` event whose actor is the
  configured bot (exact login, exact id, type `Bot`) → *building*. A **negative or incomplete
  read never authorises another POST** — the idea stays "checking" (with a *Check again*
  button that only re-reads), however many times it is asked. A label that was **definitely
  refused** is held as the explicit **sent-held** state; on an explicit tap the server first
  confirms the issue and its event history (exists, bot-owned, no label, no event) and then
  applies it once. It never removes or re-adds a label to find out.
* **Bot identity:** an issue or label event is the filing bot's only if its login matches
  **exactly**, its numeric id matches, **and** GitHub's user type is `Bot`.
* **Poll windows are reserved transactionally.** Create lookups, build polls, label reads and
  Ready rechecks all claim their ten-second window by a guard evaluated *inside* the
  transaction, so two views arriving together cannot both reach GitHub.
* Logs are fixed words (`[blockMuncherAsk] operation failed`); no exception name, message or
  lower-layer text is ever interpolated.

## Stopped builds and retry

The card reports a stopped build when an unedited fixed workflow status on the bound issue matches the completed failed run for that request. A lost reply or a timeout alone is insufficient. The existing exact preview verification still governs the Play button.

For a supported prepublication failure, the enrolled browser can choose **Try the same idea again**. The backend rechecks the original approved text and available build capacity, then attempts one scoped App comment on the existing issue. A missing acknowledgment is checked by reading that issue. The game workflow verifies the original run, unchanged approved text and one retry command before allowing a call under the same weekly limit.

`BLOCK_MUNCHER_RETRY_ENABLED=true` is a Functions-only rollout switch. Deploy the compatible Block Muncher workflow first. Leave retry off until the hosted synthetic failure, retry and matching preview pass. Stopped status works with the switch off. The normal Ask, grant, and tablet checks still apply.

## Ready: what is believed

The game workflow writes **one** issue comment on success (verified at the game default-branch
commit `28ef35d4a567db0d24b088bdb4d7b3e5f967765f`). The same fixed note and three validated
plain bullet lines follow on every success; only the numbers, hashes and the bullet contents
vary:

```
A proposed change is open for an owner to review: https://github.com/barnes-ngb/block-muncher/pull/20
Preview: https://barnes-ngb.github.io/block-muncher/preview/?commit=aedfe1a377a00e89f6344af857167ca162712dc0&sha256=efdaf787a23c9dd53180f206a85f635f7d0ac8ecb84f49bccf25e38b4e69df04

Automatic description of the intended change; it is unreviewed and may not match the code. Check the preview and the diff.
- Daytime now lasts 70 seconds instead of 60 before night falls.
- Start the preview build, then begin a new game from the title.
- Check that the top text says DAY 1 with 70s until night.
```

The comment names **no issue number**. Its owner is established by *where it was read* — the
comments endpoint of the one issue this app filed, whose number the server already bound to
the request — and by the pull request it names being branch `claude/kid-request-issue-<that
issue>` of `barnes-ngb/block-muncher` into `master` of the same repository. An optional
final newline is accepted; CRLF is read as LF over the whole body; anything else — a bare CR,
a second trailing newline, an extra or missing line, a changed note or link, a bullet that is
not plain words — makes the comment malformed (and a malformed trusted claim is a refusal,
not a guess).

A result is accepted only if **all** hold: exactly one comment on the filed issue claims to
be a result and was authored by the original `github-actions[bot]` (login, id `41898282`,
type `Bot`) and was never edited; the whole body matches the shape; the named pull request is
open, unmerged, from the exact same-repository branch for **this** issue into `master`, and
its **current head is the full commit named**; the binary fetched from the exact public Raw
URL (fixed host and path, **no redirect**, **≤ 4 MiB**, anonymous) hashes to the comment's
SHA-256; and the pull request still has that head when read again afterwards. The preview
link is then **built afresh** from the two validated lowercase-hex tokens — never reflected
from the comment — and the browser and the authenticated status path both accept **exactly**
that origin, path, key order (`commit` then `sha256`) and hex format, with no extra key and
no fragment.

The comment's note and bullets describe the change *to humans*. They are shape-checked only;
they are **never** a readiness signal and are **never copied** to the child's screen, the
private record or any other service.

A foreign, spoofed, edited, moved, mismatched or ambiguous result becomes the explicit
**sent-failed** state. So does a closed issue and a build with no answer after 3 hours. Nothing
re-triggers a build automatically and nothing promises a queue.

### Ready is not served forever

A Ready answer carries the time it was last confirmed. For 60 seconds it is served as is.
After that, **one** caller (a transactional poll window) re-reads the pull request for the
accepted immutable commit:

* still the open, same-repository pull request for that issue, same head → confirmed again,
  link kept;
* **confirmed** closed, merged, missing, re-targeted or moved → the link is dropped for good
  and the idea shows the explicit "its link was taken away" sent-failed state; nothing
  rebuilds by itself, and a head that moves back does not bring the link back;
* unreadable → nothing changes in storage, but the answer shows **"checking"** with **no
  link** until a later read confirms it. A visible Ready link is re-asked about once a minute
  by the tablet.

A damaged stored result (anything but a well-formed pull request number, 40-hex commit,
64-hex digest and the one canonical link for them) is dropped, never repaired or served.

## What was verified, and what was not

Verified by tests in this change (synthetic fixtures, injected GitHub, an in-memory
Firestore with real optimistic-transaction retry):

* enrolment one-use, same-device repeat, other device/family/child/expired/revoked denied;
* a request id from another owner is "not found"; forged family denied;
* server-side refusal of contact, personal, name, unsupported-shape text; nothing created;
* public issue content is only the two lines and the marker;
* single filing under concurrent sends; duplicate send; one active idea; weekly admission cap;
* lost issue answer + recovery by marker; absent/unreadable lookup fails closed (one POST);
* write classification: only explicit listed 4xx-with-error-body refusals are retryable;
  timeout, transport loss, redirect, 5xx, unreadable success and unclear statuses are ambiguous;
* lost label answer reconciled only by a proven label / one trusted label event; a negative or
  incomplete read never POSTs again; a definitely-refused label retried once after history
  is confirmed;
* exact filing identity (login, id, type `Bot`) for issues and label events;
* build cap, pending run, incomplete/unreadable run list all hold privately; the eight-day
  lookback; retry sends;
* transactional poll windows under concurrent views;
* Ready: the real-shaped comment accepted end to end (synthetic digest) and refused at the
  digest when bytes differ; CRLF and optional final newline; two requests with two distinct
  links; forged author, wrong type, human-pasted shape, edited, changed note, link-bearing
  bullet, extra key / fragment / foreign origin / uppercase hex, ambiguous pair,
  moved/fork/wrong-branch/wrong-base/closed/missing PR, digest mismatch, redirect, oversize,
  a push landing mid-check — all refused; **a PR that moves, closes, merges, vanishes or is
  re-targeted after Ready drops the link**, an unreadable recheck shows "checking" with no link;
* transport headers: the Issues token only on Issues endpoints, **none** on Pulls, Actions,
  Raw; no repeat of a write after a 401 or a failed token exchange;
* GitHub App exchange against a synthetic transport and a throwaway in-memory RSA key:
  RS256 JWT verifies, short lifetime, fixed endpoint, repository and permission scoping,
  over-broad grants refused, reuse until shortly before expiry, one shared exchange, fixed
  generic failure;
* tablet: switch off, setup, review shows the exact public lines, nothing sent before the
  button, words kept through refusal/lost connection/reload, same idea id on retry, stale
  identity dropped, only exactly-canonical preview links drawn (and only on a Ready answer),
  a late server draft never overwrites typed words, an explicit clear stays cleared, owner
  switch resets, a Ready that later moves loses its link on the card and on Today, Today
  shares the source, Play unchanged.

**Not verified here (needs a human or a later run):**

* the real transport against GitHub (`createGitHubPort` and the App exchange are tested only
  against a fake `fetch`), including secondary rate limits; no real key, App, installation
  or token was used or registered;
* the contract was taken from the verified public description of the game workflow's output,
  not re-read from the game repository in this run;
* a GitHub bot's `type` and a pull request's `merged` fields come from the real API's
  documented shape and are exercised only against fixtures;
* the Firebase callable wrapper deployed, App Check, and the real Admin transaction
  behaviour (the in-memory Firestore models optimistic retry, not every Firestore limit);
* the existing PR #20, issue #19 and their workflow are untouched, and no synthetic GitHub
  issue was created.

## Known limits (deliberate)

* A single shared device cannot prove who is holding it; enrolment proves only "a browser
  staff enrolled for this child".
* The dictation control is the existing `VoiceInput` forced onto the browser's own speech
  recognition (`voiceInputEnhanced: false`); where a browser has none, the child types. This
  is *browser dictation*: no audio is recorded or sent by this app and only text is passed to
  this app's endpoint, but the app cannot promise the browser keeps the sound on the device.
* An ambiguous label with no proof either way stays "checking" indefinitely (and blocks a
  second idea for that child) rather than ever re-applying the label; an operator reads the
  issue to resolve it. Same for an ambiguous filing whose marker lookup finds nothing.
* Counting every run over eight days can hold an idea early (see Limits).
* A held idea can only be sent while it is still the child's current idea; starting a
  different idea walks away from it (it stays in the private record).
* No parent history surface, approval, verdict or merge — this stage's private save and
  load is the minimum.
