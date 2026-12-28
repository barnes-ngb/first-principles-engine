# Emberwatch in Build Studio · FEAT-252

This engineering demo uses disposable synthetic profiles and local browser storage. There is no transfer from the separate preview. Browser cleanup or eviction can erase every copy. Use an isolated Chrome profile on the same loopback origin each time.

## Start

With the app dependencies installed, run `npm run dev -- --config vite.emberwatch.mjs --host 127.0.0.1 --port 5187 --strictPort` and open [local Studio](http://127.0.0.1:5187/emberwatch-local.html). Use this dedicated server for this page only. It replaces Firebase service imports, the editor and voice input with inert boundaries. External links are disabled here. The ordinary app and its production build receive no capability.

A fresh tab defaults to A. Reload keeps the tab’s synthetic profile, including disabled profiles. Select A and start the village. Tap the two shining logs and the gate gap. Start night, then at dawn tap the tower across the stream. Tap the bell to try Pine and Gatepost. Apply after a ring. Pause and choose **Save & leave**. Reopen Chrome at the same address, continue and start the next night. Undo in daylight and check the following night. Back or Save & leave in practice retains the real village. Spoken clues require an installed local English voice.

## Courier’s Lantern · FEAT-255

This local experiment uses the same fixtures and optional account emulator as the watchtower bell. Leave the hosted tablet trial on its existing build. Its older reader does not understand lantern fields. Keep these synthetic worlds separate.

After finding the tower, tap **Bell** or the **Tonight** picture. The path runs from Pine to Gatepost. Test when the light should shine and when the bell should turn the creature around. **See example** shows a late light in practice and preserves the draft. **Try again** returns to the controls. The pale tracks mark the previous test. A check means the event ran, a hollow circle means the creature turned or fled too soon and a dash means Off. **Hear clue** uses an installed local English voice if available.

- Try Gatepost for the light and Pine for the bell. The bell wins and the light misses. Try the reverse order or the same spot for both. The letter on the bag stays visible through the turn. Tap the creature early to see a chase instead.
- **Apply** needs a completed bell test of the chosen pair, including a missed light or Off. A chase or the example cannot apply. **Cancel** in the editor discards the draft. **Leave test** drops practice. **Undo** in the village restores the previous pair. A local save failure keeps the old pair until Retry succeeds.
- On a real night, a lit bag reveals a matching letter on the bridge at dawn. Tap it in daylight to bring home a mailbox. It stays beside the cottage. The tracks and event rows at dawn show **Last night** even after editing **Tonight**.

Schema 2 keeps the original bell fields. Optional `shine`, `activeShine` and `undoShine` follow the chosen, active and previous bell respectively. Absence means Off. The clock and active pair restore the light and the turn. Optional `chaseAt` stores the turning time for a manual chase with an active bell. The optional `courier` state advances from absent to `clue` to `mailbox` only at home. No practice state is saved. A read of an older schema 2 village preserves the exact operation. Apply and Undo checkpoint locally. For the [account emulator](ACCOUNT.md), use **Save & leave** or the explicit sync action and wait for confirmation.

## What is exercised

- The real child chooser receives settled synthetic reads. The ordinary Studio access predicate and an additional per-session capability gate the card. The chooser checks held work before the lazy import and again before entering. The same chooser stays mounted under a modal, so an Ask draft survives the visit. The Ask form uses a synthetic test transport. No MakeCode, speech capture, public submission, Firebase, credit worker, hours, learner or reward path runs in this fixture. Test ordinary queued credits separately in the existing suites.
- The valley uses the original prototype artwork, touch paths and timing with shadow-scoped styling. One simulation runs ordinary play and practice. A local checkpoint has an owner, world, visit, operation ID, predecessor and pending flag. Rule changes become real only after a successful checkpoint. A blocked or invalid read offers Retry. Keep that profile intact and fix the storage problem before retrying. Schema 1 world data in an owned envelope migrates on a copy. Anonymous preview slots are never read.
- A Web Lock serializes each synthetic device visit. A separate short lock protects the simulated account on card reads, entry and exit. Movement checkpoints stay local. Accepted operations are retained for exact retry checks, including a lost response followed by a newer account version. Competing changes require an explicit choice and preserve the other copy under the local key with an archive suffix. Receipts and archives are local test data with no automatic cleanup or restore UI. Web Locks and a secure loopback context are required. Offline mode is an interruption simulation after a verified read. It provides no offline app installation or real login.

## Reproduce failures

Use Chrome DevTools on this page. All hooks belong to `window.studio`.

| Call | Result |
|---|---|
| `studio.profile('B')` | Separate child. Use `other` for another family, `parent` for no play, `off` for no game capability, `disabled` for no enrollment, `unmapped` or `loading` for missing identity. Switch back with `A`. |
| `studio.fail('write')` | Try Apply. Cancel or set `studio.fail('none')` and Retry. |
| `studio.fail('read')` | Switch profile to force a read. Clear the fault and Retry. |
| `studio.fail('offline')` or `studio.fail('lost')` | Change the world and leave. Local progress remains pending. Clear the fault and Retry. |
| `studio.world()`, `studio.game()` | Copies of the real and currently displayed simulations during a visit. |
| `studio.key()`, `studio.accountKey()` | Storage keys for inspecting synthetic envelopes, including `world.schema`. |
| `studio.hold(0)` or `studio.hold(1)` | Simulate pending Apple Dash or Lantern Cove work before tapping the card. `studio.clear()` clears the synthetic pending games. |

For a conflict, finish an initial save and open [device two](http://127.0.0.1:5187/emberwatch-local.html?device=2) in the same Chrome profile. Enter both, make different changes, and leave each. Compare both summaries and select which one to keep. A second tab for the same device should instead offer Retry while that village is open.

Run `npx vitest run --maxWorkers=1 dev/emberwatch src/features/build-studio/BuildStudioChildEntry.games.test.tsx` for the focused regression checks. Physical tablet usability, family validation, real identity and account sync are separate work.
