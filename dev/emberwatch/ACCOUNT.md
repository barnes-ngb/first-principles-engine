# Emberwatch account continuity · FEAT-253

## Keep My Crossing · FEAT-270

At the lighted dock the optional river.crossing holds one name, four weather cards, Pip’s settings and either a courier card or null for manual steering. The child chooses Keep and confirms any replacement. Rehearsal starts fresh and ignores hand assists. Guests receive only the weather. No practice progress, hours or rewards are added.

Deploy a compatible reader first with VITE_EMBERWATCH_CROSSING unset. Preserve the other existing Emberwatch switches. Only after checking the reader can round-trip an old and a new world, enable VITE_EMBERWATCH_CROSSING=true alongside outing and Busy Night. Roll back to that compatible reader with writing disabled. Pre-FEAT-270 builds reject villages with a kept crossing. Avoid clearing local data or starting a replacement village. Verify retry on lost sync, conflict handling and the same boat on a second device before release.

Local engineering trial with synthetic identities only. Use the separate [browser-only fixture](README.md) for the earlier simulated account. Neither trial imports preview games, enables family access or changes the ordinary app’s game list.

## Firefly Trails · FEAT-259

The authorized Emberwatch card in regular Build Studio and the local account emulator offer **Firefly Trails** directly. The existing access and Studio claim checks apply. A first-time player can start the challenge before creating a village. Only a confirmed garden from the card’s verified view supplies the flower locations. Otherwise the practice garden places Moon at the bridge and Sun at the tower. Pending edits stay separate. A conflict can display the confirmed account garden without resolving either copy. The private tablet trial has no Firefly entry.

Start with the editable example, **Fly to Moon → Flash → Fly home → Flash**. Tap **Try** to follow each step. **Play my game** hides the instructions. Watch the rings and tap the places in order. Move the last Flash one place left to make both flashes happen at the same bed. Flying alone creates no ring. Add up to four steps, select a step to move or remove it, clear the trail or reset the example. Both flower types can share a bed. A repeated destination makes a small hop.

Only a completed rehearsal of the current trail with at least one Flash unlocks play. Replay has no penalty or response deadline. Slow trace shows the instructions again. Hiding the tab interrupts a demonstration and offers a restart. Leaving discards unsaved changes and taps. This activity never opens, creates or syncs a village and adds no Studio version, hours, evidence, reward or account setting. It does not enable the garden editor.

### My Firefly Game · FEAT-260

After a successful **Try**, tap **Keep my game**. You can keep a game before anyone solves it. Look for **Saved in this browser**. Open Firefly Trails again on the same profile in the same browser. **Play mine** goes straight to the hidden challenge with the original flower locations. Replay and Slow replay keep the instructions hidden. **Change a copy** starts from the saved trail and layout. **Start example** uses the current garden or the practice layout. You can play the original while trying a variation. Only a tested copy and **Replace my game** replace the single saved game. Cancel leaves the copy open.

The local slot `emberwatch:firefly:v1:<familyId>/<childId>` holds a schema, owner, revision, commands and frozen garden rule. It contains no taps, answers or village state. Replay derives the answer. The slot is separate from account history and the tablet demos. It has no upload, cross-device sync or recovery service. Clearing site data or losing the browser profile can remove it.

Saving uses an exclusive Web Lock, checks the active visit again, compares the original bytes and verifies the write. Retry after a failed write keeps the tested edit. If another tab changed the game, Retry rereads the slot without saving. Test changes and confirm a replacement explicitly. Invalid or unreadable records stay protected. New saves and edits remain separate from village checkpoints, including local pending work.

## Courier’s Gardens · FEAT-257 and FEAT-258 · separate demos

Use the account emulator below with a disposable group. Open a village with a mailbox, or find the tower after night one and try the [lantern](README.md). After a real night reveals the bag, collect the bridge letter. In daylight, tap the mailbox or its stamp invitation. Bell remains available separately.

Pick the stamp to compare and a bed for each branch. **Try both** delivers Moon and Sun in order. Change a choice to clear the test. **Day** and **Night** only change the practice view. **Hear clue** uses a local English voice when available. **See example** runs a separate mixed bed and **Back to my rule** restores the draft. Only a complete direct test enables **Apply**. Leave to discard. Undo restores one previous planting or the unopened mailbox.

The existing schema 2 snapshot gains optional `garden` and `undoGarden` only through a garden change. Each rule contains `stamp`, `then` and `else`. A null undo target means unopened. After Undo the target is absent. Plots, deliveries, examples and drafts are never stored. The demo uses existing checkpoint, retry, account conflict and history paths.

The updated reader validates and preserves both keys even with editing disabled. Normal village actions keep the applied and Undo rules intact. The chooser includes the planting in each summary and the Undo target in conflict details. Only the dedicated account emulator and the standalone tablet demo supply the editor module. The regular app and private trial never supply it.

Older deployed readers still reject these keys. Never copy these synthetic saves into family storage. Before any account rollout, account for pending offline and trial copies, upgrade every reader or isolate incompatible histories, and test reopen and rollback. Never rewrite a confirmed operation to remove fields.

### Standalone tablet preview

Build with `node node_modules/vite/bin/vite.js build --config vite.emberwatch-gardens.mjs`. Serve only `dist-emberwatch-gardens/` on its own HTTPS origin or loopback. This disposable static game uses no accounts, service worker, external services, pairing, analytics or school credit. It requires local storage and Web Locks. The synthetic village starts at a daylight mailbox with a working gate, lantern and bell. Tap **Start**, then **Mailbox**. Pause and choose **Save & leave**. Return in the same browser on the same origin and tap **Continue**.

The save key is `emberwatch:couriers-gardens:preview:v1`. Its `:started` marker guards against a missing village. A page that has already seen a village also refuses to start over if both keys disappear. Entire browser data loss followed by reload is indistinguishable from first use. Private browsing, clearing site data, an expired address or a different origin can lose access. The preview has no transfer or backup service.

Opening uses an exclusive tab lock. Close the competing village before retrying. A stale, unknown or damaged copy is never silently replaced. Failed planting writes keep the previous checkpoint and offer Retry or Cancel. If storage is unavailable, restore browser access and retry. Leave without saving discards progress since the last successful checkpoint.

## Regular Build Studio · FEAT-256

The regular child chooser loads `Release.jsx` separately from the other games. The signed-in family must match the app session and the resolved child’s family. The existing opt-in at `families/{uid}/settings/buildStudio_{childId}` must name this child and have `enabled: true`. A separately approved `families/{uid}/settings/emberwatchRelease` document must contain exactly `schema: 1`, the matching `familyId`, the matching `childId` and `enabled: true`. The page creates neither setting. Fresh server snapshots open the card and every account transaction checks both settings again. Cached, pending, disabled or failed permission reads close access. The shared family database rules are unchanged. This is an app restriction within a family login.

The card and account store use the same village and operation history as the tablet trial. The trial grant stays separate. Browser-only work remains on its original origin. In the trial choose **Save & leave**, wait for **Saved to your account**, then refresh regular Build Studio before starting a village. Opening the chooser alone never creates a village. Pause and use **Save & leave** in regular play before switching devices. If access closes, keep the browser data and return with the approved profile to recover the last local checkpoint. Emberwatch does not queue school credit.

## Run on loopback

With the app dependencies, Firebase CLI and emulator prerequisites available, put a temporary local configuration beside a byte-for-byte copy of the repository’s `firestore.rules` in a disposable directory. Save this as `firebase.local.json` there.

```json
{
  "firestore": {"rules":"firestore.rules"},
  "emulators": {
    "firestore":{"host":"127.0.0.1","port":8187,"websocketPort":9157},
    "auth":{"host":"127.0.0.1","port":9197},
    "ui":{"enabled":false},
    "hub":{"host":"127.0.0.1","port":4417},
    "logging":{"host":"127.0.0.1","port":4517},
    "singleProjectMode":true
  }
}
```

Run `firebase emulators:start --config firebase.local.json --project demo-emberwatch --only auth,firestore` there. From the app root run `npm run dev -- --config vite.emberwatch-account.mjs --host 127.0.0.1 --port 5188 --strictPort`. Open [account Studio](http://127.0.0.1:5188/emberwatch-account.html?group=practice) in two separate Chrome browser profiles. Use the same group on both devices. Pick a different lowercase group for an independent test. Use only this page on this dedicated server. Auth and Firestore data are disposable and resetting Auth changes family IDs. Browser cleanup can erase pending saves and archives.

1. Start as A. Gather logs, build the gate and play through the night. Pause, choose **Save & leave** and wait for **Saved to your account**. Reload the other browser and continue. Compare the whole local JSON world before continuing with `JSON.parse(localStorage.getItem(studio.key())).world`. The live clock can advance immediately after entry.
2. Close a visit without confirming. Reopen in the same profile and check **Sync to account**. Checkpoints stay local until a confirmation. Back pauses for a choice. Practice changes stay in memory unless applied.
3. Use `studio.fail('offline')` before saving to simulate a failed transaction, or `studio.fail('lost')` to drop the result after a transaction. Clear with `studio.fail('none')` and retry. Try advancing the other browser after a lost response. The accepted operation is recognized even after a newer revision. A confirmed, unresolved operation blocks further editing until checked.
4. Open the same revision in both browsers, make different changes and save each. Choose a copy on the second device. Keeping the device copy confirms a new account save against the observed revision. The unchosen copy is retained under a local archive suffix. There is no archive restoration UI or automatic cleanup.
5. Switch to B, other, parent, disabled, off, loading and unmapped. Test rapid switches with `studio.profile('B')` during play. Test a withheld local read with `studio.fail('read')` and reselect the profile. Clear the fault and retry. Use `studio.fail('write')` to block checkpoints. Test held work with `studio.hold(0)` and clear the synthetic hold with `studio.clear()`.

## Boundaries and data

The dedicated Vite configuration supplies synthetic profile and child providers to the real active-child mapping, BuildStudioPage, enrollment listener, versions listener and chooser. Player A exercises the Lincoln profile role and Player B the sibling role. Emulator Auth supplies the family UID. Newly created test families receive fixture enrollment and mapping documents once. A missing or disabled grant on a returning family stays closed. The page requires fresh server snapshots, a matching chooser identity, enrollment and an enabled per-child capability. Parent controls, credit processing, voice capture, MakeCode and live Ask traffic are disabled in this fixture. Existing academic, credit and reward paths receive no village writes.

The SDK transaction checks enrollment and capability at `families/{uid}/settings/buildStudio_{childId}` and `families/{uid}/emberwatchAccess/{childId}`. The versioned world at `families/{uid}/emberwatchWorlds/{childId}` and its `operations/{id}` snapshot advance together only against the expected predecessor. The client treats operation snapshots as immutable and verifies their payload on retry. A Web Lock serializes local visits. A failed verification cannot initialize a blank replacement. Unsupported account schemas require investigation. No account migration or offline cold start is provided.

The unchanged Firestore rules enforce the family UID. Child separation is an application behavior within that family. A family credential can access sibling records directly under those rules. Separate child authentication, trusted enforcement, retention, live provisioning and physical tablet testing remain open before any release.

Run `npm test -- --run dev/emberwatch` for focused tests. The transaction double exercises deterministic failures. Use the separate emulator trial above to exercise the SDK, rules and independent browser stores.

## The Lost Courier · FEAT-261 · staged release

The synthetic account entry opts into both entrances. Start a village deliberately, choose Follow Pip during daylight and confirm Follow Pip & save. Alternatively finish a Firefly round, guide a traveler on the practice copy and choose to enter. Firefly keeps its existing browser slot. Entering requires the usual game claim, verified village and collision checks. The trial and garden preview keep river writes off. Ordinary app builds default to reader only. The ordinary app's writer flag is `VITE_EMBERWATCH_OUTING=true` at build time. Leave it unset for the reader stage.

The optional schema-2 `river` map travels with the original village. Each visit checkpoints the whole world locally. Gatherers share the five daily shore logs and the same pack, with no extra resources or changes to gate costs. The valley clock pauses on the river screen. Pip works there only while visible, outside teaching and saving. On return jobs use actual stock and progress. One active job can be replaced by another, with previously tested plans available to reuse. Replaying the landing keeps the lighted dock.

Confirming the outing allows milestone sync for construction, applied plans, takeover/resume, completed or blocked helper work, rescue, watch outcomes, route milestones and lighting the dock. Other actions such as individual signals and puzzle switches checkpoint locally. Save & leave from the village to send the latest checkpoint before changing devices. While syncing, freeze the scene. On failure retry the confirmed operation or return to Studio for conflict resolution. A failed local write instead offers retry or cancellation before showing the new world.

Before any authorized rollout, confirm the actual village in Build Studio, preserve trial saves and pending operations on their original devices before expiry, and resolve any missing village. Release and verify compatible readers on all relevant clients first, including any still-active trial. Verify existing head, predecessor, operations and local pending copies. A pre-reader client fails closed on a river world. Never clear a device or create a replacement village to bypass verification. Rehearse rollback by disabling the writer while retaining this reader, opening a newer save, playing ordinary village actions and comparing river fields after reopening. Do not roll back to an incompatible reader. Only after those checks and separate approval should a later build enable the writer. Physical tablet play, child observation and duration remain separate checks.

## Pip’s Busy Night · FEAT-262 · local experiment

In the synthetic account fixture, light the dock in The Lost Courier. On return choose **Follow Pip · Busy Night** in daylight, then **Follow Pip & save** and **Pip’s Busy Night**. Any lit dock works, including during a replay. The real clock and river job pause. Take a turn by hand or pause and resume. Play through a night, then choose **Teach Pip** to try that forecast again. **I have an idea** opens the shadow choice and Night 4. Choose the priority action yourself. Compare the highlighted decision with the fuel spent and the boat’s move. After a delay, step back, take over or retry. **Back to my rule** keeps the draft and its forecast during hand play and starts a fresh test.

**Apply** becomes available after Pip brings the boat home unaided with a changed rule or forecast. It saves only the dock routine via the existing village checkpoint and account milestone. The optional schema-2 `river.routine` holds the tested night (1–4), fetch threshold `below` (1–3) and `shadow` (empty, watch or fetch). Replacing it preserves one `river.previous` with the same fields. **Restore previous** consumes that slot, or returns to hand play if none exists. **Replay Pip** reloads the applied rule and its forecast. Leaving discards practice, including the lamp fuel and turn history. No changes to the real job, wood, trial, access, credit or learning records.

Keep `VITE_EMBERWATCH_OUTING=true` and leave `VITE_EMBERWATCH_BUSY_NIGHT` unset for the regular app’s compatible reader. The dedicated synthetic account entry enables both. Before any separately approved release, verify compatible readers across all clients, including cached clients and any active trial. Check head, predecessor, immutable operations and pending local copies. An older reader rejects a world with the new fields. Preserve the pending copy and update the reader before retrying. Never clear it or start a replacement. Rehearse a lost reply, a concurrent device, another child and reopening with the writer off. Verify ordinary play still preserves both fields. Only then consider enabling `VITE_EMBERWATCH_BUSY_NIGHT=true` alongside the outing flag. Roll back by removing only the Busy Night flag and retaining the reader. Physical tablet use and voluntary repeat play remain unverified.
