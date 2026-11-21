# Block Muncher — "Ask for a change" (LOCAL-VISION-005 C / LOCAL-VISION-007 slice 5)

**Status: local candidate. Not deployed. Off by default.** Game PR #20 stays unmerged.
Nothing here was run against GitHub, Firebase, a model or any real data — every test uses
synthetic fixtures and an injected transport.

This note is the operator's reference and the record of exactly what this slice does and
does not do.

## What it is

A feature-gated **Ask for a change** control on the existing Block Muncher card (beside
**Play**, which is untouched). A child on an **enrolled tablet** answers two fixed
questions — *What do you want to change?* and *How will you know it worked?* — typed or
dictated with the browser's own dictation (no audio is ever sent). A review step shows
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
disabled (`readBlockMuncherConfig` returns `null`):

| Variable | Meaning |
| --- | --- |
| `BLOCK_MUNCHER_BOT_LOGIN` | the Issues-only bot's exact login (not `github-actions`) |
| `BLOCK_MUNCHER_BOT_ID` | its numeric GitHub id — must match the game workflow's bot |
| `BLOCK_MUNCHER_WORKFLOW_FILE` | the game workflow file whose runs count against the build cap |
| `BLOCK_MUNCHER_BASE_BRANCH` | the PR base the workflow targets (e.g. `main`) |
| `BLOCK_MUNCHER_BRANCH_TEMPLATE` | the issue-specific PR branch; must contain `{issue}` |
| `BLOCK_MUNCHER_RAW_PATH_TEMPLATE` | repo-relative path of the published binary; must contain `{sha}` (also `{pr}`, `{issue}`) |
| `BLOCK_MUNCHER_PAGES_PATH_TEMPLATE` | Pages path of the preview; must start `/block-muncher/` and contain `{sha}` |

The secret is `BLOCK_MUNCHER_GITHUB_TOKEN` — a **separate** Cloud Function secret holding an
Issues-only, repository-specific token for that bot identity. It is not `GITHUB_PAT`.
The repository (`barnes-ngb/block-muncher`), Pages origin, Raw origin, API origin and the
label (`kid-request`) are constants in `functions/src/blockMuncherAsk/config.ts`; nothing
the browser sends can change them.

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
* **The game's public cap:** five build starts per rolling week, and a new start can replace
  a pending run. Before *each* of the two GitHub side effects (filing, labelling) the server
  proves there is room: the workflow run list must be complete, under five in the rolling
  week, with nothing queued/pending. Anything unreadable is treated as **no room**.
  An idea with no room is **held privately** with its confirmed words and sent only when the
  child taps again once there is room.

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
  title, body, author login **and** id match exactly. Nothing found — or an unreadable
  lookup — leaves the idea "checking" and sends nothing. (A POST the process died during is
  therefore never silently repeated; it needs an operator to look. That is the fail-closed
  price of the rule, accepted deliberately.)
* Only a GitHub **4xx** is "definitely unsent", and only that allows an explicit **Try
  again** that posts a second time.
* The label is applied once. If its answer is lost the server reads the issue's current
  labels **and** its event history (the workflow may already have consumed it): present or
  ever applied by the bot → *building*; provably absent → the explicit **sent-held** state
  (retry applies it once); unreadable → keep waiting. It never removes or re-adds a label to
  find out.

## Ready: what is believed

The comment shape below is **this app's side of the contract, written from the run-prompt.
The game repository and workflow were not readable in the run that wrote it, so the workflow
must be compared against it before this feature is enabled.** Until they agree the result
is simply never accepted (the idea shows "building", then "did not finish") — it can never
produce a wrong link.

```
<!-- block-muncher-kid-request-result v1 -->
Preview ready for issue #<issue>.
Pull request: #<pr>
Commit: <40 lowercase hex>
SHA-256: <64 lowercase hex>
```

A result is accepted only if **all** hold: exactly one comment on the filed issue claims to
be a result and was authored by the original `github-actions[bot]` (login, id `41898282`,
type `Bot`) and was never edited; the whole body matches the shape and names this issue; the
named pull request is open, unmerged, from **this repository's own** branch
(`BLOCK_MUNCHER_BRANCH_TEMPLATE`) into the configured base, and its **current head is the
full commit named**; the binary fetched from the exact public Raw URL (fixed host, **no
redirect**, **≤ 4 MiB**) hashes to the comment's SHA-256; and the pull request still has that
head when read again afterwards. The preview link is then **built** from the verified
numbers and the configured Pages template — nothing is reflected from the comment — and is
checked once more in the browser (`isPreviewUrl`) before it can be a link.

A foreign, spoofed, edited, moved, mismatched or ambiguous result becomes the explicit
**sent-failed** state. So does a closed issue and a build with no answer after 3 hours. Nothing
re-triggers a build automatically and nothing promises a queue.

## What was verified, and what was not

Verified by tests in this change (synthetic fixtures, injected GitHub, an in-memory
Firestore with real optimistic-transaction retry):

* enrolment one-use, same-device repeat, other device/family/child/expired/revoked denied;
* a request id from another owner is "not found"; forged family denied;
* server-side refusal of contact, personal, name, unsupported-shape text; nothing created;
* public issue content is only the two lines and the marker;
* single filing under concurrent sends; duplicate send; one active idea; weekly admission cap;
* lost issue answer + recovery by marker; absent/unreadable lookup fails closed (one POST);
* lost label answer reconciled from labels and history; provably-unsent label retried once;
* build cap, pending run, incomplete/unreadable run list all hold privately; retry sends;
* Ready: two requests with two distinct links (fixtures numbered 60 and 70); forged author,
  human-pasted shape, edited, ambiguous pair, moved/fork/wrong-branch/wrong-base/closed/missing
  PR, digest mismatch, redirect, oversize, a push landing mid-check — all refused;
* tablet: switch off, setup, review shows the exact public lines, nothing sent before the
  button, words kept through refusal/lost connection/reload, same idea id on retry, stale
  identity dropped, only preview-shaped links drawn, Today shares the source, Play unchanged.

**Not verified here (needs a human or a later run):**

* nothing was run — the author had no command tool, so **every test in this change was
  written but not executed**; the coordinator's run is the first one;
* the live game repository, workflow, bot identity, Pages layout, comment shape and Raw
  path (all assumptions named above);
* the real transport against GitHub (`createGitHubPort` is tested only against a fake
  `fetch`), including secondary rate limits;
* the Firebase callable wrapper deployed, App Check, and the real Admin transaction
  behaviour (the in-memory Firestore models optimistic retry, not every Firestore limit);
* the existing PR #20, issue #19 and their workflow are untouched.

## Known limits (deliberate)

* A single shared device cannot prove who is holding it; enrolment proves only "a browser
  staff enrolled for this child".
* The dictation control is the existing `VoiceInput` forced onto the browser's own speech
  recognition (`voiceInputEnhanced: false`); where a browser has none, the child types.
* A held idea can only be sent while it is still the child's current idea; starting a
  different idea walks away from it (it stays in the private record).
* No parent history surface, approval, verdict or merge — this stage's private save and
  load is the minimum.
