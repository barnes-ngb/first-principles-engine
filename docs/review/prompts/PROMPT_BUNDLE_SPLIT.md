# PROMPT — Split the first load (`ARCH-05` + `ARCH-08`)

> **Run in:** Claude Code web, on the repo. **One run, one PR.** Never merge.
> **Written:** 2026-12-26, from measurements at `62f30d5`. Re-measure first; the tree moves.

You are closing `ARCH-05` and `ARCH-08`. No feature, copy, stored data or prompt changes.

## What was measured

Throwaway `vite build`s of `62f30d5`, each step added to the one before. The experiment was not committed,
so these are hand-recorded build outputs. Reproduce them with `npm run build` as you go.

| Step | Entry chunk | gzip |
|---|---:|---:|
| `main` today | 4,744.79 kB | 1,418.97 kB |
| 1. `React.lazy` every routed page except `TodayPage` and `NotFoundPage` | 2,473.55 kB | 749.22 kB |
| 2. Also lazy: `AvatarThumbnail` at its four call sites, and `KidTodayView` | 2,370.10 kB | 714.92 kB |
| 3. Also cut the last static import path to `three` (below) | **1,812.80 kB** | **574.43 kB** |

`ARCH-08` calls the Three.js import a *prerequisite for any bundle split*. It is not: step 1 does not touch it.

**Three.js stays in the entry until the last static path to it is gone.** Two of the paths are plain data:

- `core/xp/armorTiers.ts` imports `TIERS` from `avatar/voxel/tierMaterials.ts`, which imports `three`.
- `avatar/armorPieceState.ts` imports `XP_THRESHOLDS` from `avatar/voxel/buildArmorPiece.ts`, which imports
  `three`. `AppShell` reaches it through `armorGate` and `armorStatus`.

## Do

1. **Move the two constants** to modules that import nothing from `three` (for example
   `voxel/tierThresholds.ts` and `voxel/xpThresholds.ts`). Re-export them from the old paths. The values are
   XP thresholds: move them byte for byte and pin them by test.
2. **Lazy the routes** in `src/app/router.tsx`. Put one `Suspense` inside `AppShell`, around the outlet, so the
   navigation never disappears while a page loads.
3. **Lazy `AvatarThumbnail`** in `AppShell`, `ContextBar`, `ProfileMenu` and `KidTodayView`, and **lazy
   `KidTodayView`** in `TodayPage`. Each thumbnail needs a same-size placeholder so the header does not jump.
4. **Handle a chunk that fails to load.** This is the real risk of the change. Hosting rewrites every unknown path to
   `index.html`, so a tab left open across a deploy asks for a deleted chunk and gets HTML back. Reload once
   automatically, guarded so it cannot loop, then show a plain sentence with a *Reload* button. Never reload
   while a page holds unsaved work: the failure happens on navigation, so check that the existing exit guards
   (Mine, Build Studio, Stonebridge) still run first. `books/makeBookPdf.ts` is the existing example of
   turning a failed chunk into a sentence.
5. **Add a guard test**: walk the static imports from `src/main.tsx` and fail if any reach `three`. Give it a
   positive control. Without it, one new import silently puts Three.js back.

## Expect

- With all the steps applied, `tsc` was clean and a subset of the suite was run (`src/app`, `src/components`,
  `src/core/xp`, `src/features/avatar`, `src/test`, the Today page tests and the two route tests). Three tests
  failed, all in `stonebridgeDestinations.test.tsx`, because they compare a route's element type to the page
  function. Rewrite them to render or resolve the lazy page. Do not delete them. The full suite was **not** run.
- Opening Today still fetches the Three.js chunk for the header thumbnail, but after first paint. Whether the
  thumbnail should be a flat picture is a separate decision for the owner.

## Finish

State before and after entry sizes in the PR. Drive Today, a kid Today, Books and the Mine in the browser with
the network throttled. Update the `ARCH-05` and `ARCH-08` rows, then follow `CLAUDE.md`'s *End of run*.
