# Emberwatch · First night

Open **Emberwatch.html** directly in Chrome. This standalone prototype has no server, accounts, external assets or project dependencies. Keep the same file path and browser profile to resume a disposable village. Local browser storage can be cleared or unavailable. The game displays a warning when it cannot save.

## Play

- Tap a shining log and wait for the hero to reach it. Find the next one and tap the opening in the fence.
- Choose **Start night**. Watch what happens at the gate, or tap the creature to chase it away.
- If the lantern goes dark, tap the gap at dawn. The fallen planks are enough to repair it.
- After either first night, tap the glint across the stream. The watchtower bell comes home to the gatepost. Skip it to keep playing as before. An earlier save with a tower visit gets the bell automatically. A night already in progress keeps its original encounter.
- Tap the gold bell in daylight. Choose **Pine** or **Gatepost**, then **Try**. The bell flashes and the tracks show how close the creature came. Tap the creature first to chase it away by hand. **Try again** lets you compare the last trail. Once the bell rings, **Apply** keeps the timing for future nights. **Undo** in the bell menu restores the previous timing once.
- Choose **Try a rule** and compare two and three logs. Each practice village starts in the same place. **Leave test** discards the experiment. **Apply** changes future prices only. Tap a standing gate in daylight to take it down and recover its original wood. A free repair returns none.
- **Pause** opens **Save & leave**. A reload from the same file offers **Continue**. No saves move between devices or into Build Studio. Local spoken clues depend on an installed English voice.

If Apply fails, **Retry** repeats the same change. **Cancel** returns to practice. Reloading discards the pending change. If the game cannot read the slot at startup it protects the slot and offers temporary play only. Reopening loses that temporary play. Use a single window. The game checks for stale copies before writing, but local storage cannot guarantee exclusive access between simultaneous writers.

## What to test

Try both outcomes from the same morning. With two logs nearby, the three-log rule should send the player over the bridge. Tap the gate with too little wood, reverse a rule, and interrupt a practice run. Check the original gate, inventory and clock. Cancel a touch, hide Chrome during the attack, reload at dawn, leave the tower alone and keep playing. A second window with an outdated save should stop instead of replacing newer progress.

The optional Node check uses a separate Chrome session and a local Playwright Core installation. Run `node check.mjs` from this folder with Chrome installed. If needed set `PLAYWRIGHT_CORE` to an existing absolute Playwright Core index.mjs path. It uses touch emulation and temporary synthetic data. It does not test a physical tablet.

## Boundaries

This local experiment covers one valley, one repeating encounter and two editable rules. The map and starting supplies are fixed. A visual block editor, cloud saves, AI coaching and connections to learning records belong to later milestones. No app or family records are read or written.
