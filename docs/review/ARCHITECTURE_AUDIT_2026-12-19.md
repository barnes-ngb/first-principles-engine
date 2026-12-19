# Architecture Audit — 2026-12-19

> **Type:** Monthly deep audit (scheduled run, routine "Bigger architecture fixes").
> **Auditor:** Claude Code · **Date:** 2026-12-19
> **Branch:** `claude/great-albattani-kem5dq` · **Agenda:** the monthly deep-audit conversation starter
> (health report → file growth → data model → prompts → tests → bundle → tech debt → output), checked against
> `docs/review/prompts/PROMPT_ARCH_AUDIT.md`.
> **Rule:** inspect / validate / propose only. No structural fix is applied here. New findings are filed as new
> ledger rows; no existing row is rewritten.
> **Prior audit:** `ARCHITECTURE_AUDIT_2026-10-25.md` (window end `65ee1ab`, 2026-10-23).
> **Window covered:** `65ee1ab` → `8a658dd` (`origin/main` when this run started). **246 commits, 355 files,
> +108,206 / −2,377** (`git log --oneline 65ee1ab..8a658dd | wc -l`; `git diff --shortstat 65ee1ab 8a658dd`, on a
> full-history clone — `git fetch --unshallow` was run first, because a shallow clone gives a wrong commit count).
>
> **Headline:** **No monthly audit ran in November.** This window is roughly twice the size of the last one, and
> all of it landed without an architecture pass. Most of the growth is two new feature lanes, **Build Studio**
> (Arcade games, automatic hours credit, the Block Muncher ask) and **Stonebridge** (the village, the hero and the
> library-return flow), plus a long run of Knowledge Mine save-recovery fixes. The architecture finding is the same
> one as October, now larger: **new work lands in single files and in the one eager bundle**. The repo's largest
> file is now `useQuestSession.ts`, not `PlannerChatPage.tsx`. The main bundle has passed its pre-`FIX-253` size.

---

## Step 0 — Baseline

Run in this environment on a fresh `npm ci` (root and `functions/`) of the tree at `8a658dd`:

```
npm run lint                      → 0 errors, 2 warnings (StickerLibraryTab.tsx:374 exhaustive-deps;
                                    usePlannerAskHandoff.ts:731 unused eslint-disable directive)
npx tsc -b                        → CLEAN
npx vitest run                    → 913 files, 14,467 passed + 1 skipped, 0 failing
cd functions: npm run lint        → CLEAN
cd functions: npx tsc --noEmit    → CLEAN
cd functions: npm test            → 83 files, 1,956 passed, 0 failing
npx vite build                    → dist/assets/index-*.js 4,741.00 kB │ gzip: 1,417.75 kB
```

**Baseline: GREEN.** The three `useQuestSession.ts` `exhaustive-deps` warnings that every audit since
the summer has carried are **gone**, removed by the Mine save-recovery work. The new warning is an unused
`eslint-disable` directive in `usePlannerAskHandoff.ts:731`, which `--fix` can remove mechanically. It is not
applied here because this run makes no source changes.

**Census (committed scripts):**

- `node scripts/health-census.mjs --rev=8a658ddf0f8ca1d63884ba1c5f8660bed1bab960 --as-of=2026-12-19` gives
  **532,314** TypeScript lines under `src` + `functions/src` (tests included), **914** test files, **4,288**
  reachable commits and **82** CURRENT documents, of which **77** were last touched more than 30 days ago. The last
  `HEALTH_REPORT.md` snapshot, pinned at `12ad312` on 2026-09-28, gives 382,731 / 724 / 3,783 / 74 / 42.
  **`HEALTH_REPORT.md` has not been regenerated since that snapshot** (filed as `DOC-31`).
- `npm run census:arch-audit -- --base=65ee1ab` gives **1,060** non-test files scanned, **22** production files
  ≥ 1,500L and **89** files with |net delta| > 150L since the base. It also reports **17 name-literal sites in 15
  files**, the same as the last three audits, and **22** `CHAT_TASKS`.

## Lenses

- **Learning-loop integrity:** no new break was traced this window. The Mine save-recovery series (UX-49x)
  *strengthens* the save half of the loop. The cost is the size of the hook that carries it (1.1).
- **Multi-kid generality:** the name-literal census is unchanged at 17 sites / 15 files, so the two new lanes
  added no name gate. Build Studio access is a per-child opt-in document (`settings/buildStudio_{childId}`), so it
  gates on capability.
- **MO→TX:** no new state-specific code found. Build Studio's automatic credit writes `hours` through the existing
  fold and adds no MO assumption.

---

## Step 1 — Architecture & tech debt (Band 1)

### 1.1 `useQuestSession.ts` is now the largest file in the repo — 4,205L (`ARCH-56`)

`census:arch-audit` reports **+1,930** for this file since `65ee1ab`, from 2,275 to 4,205. `KnowledgeMinePage.tsx`
grew **+1,439** in the same window, to 2,227. `ARCH-04` was filed against this hook at about 2,200L and still
describes it as handling five question pipelines. That description is now incomplete. Most of the growth is a
**save/recovery lane**: `publishSourceSave` (:814), `retireReplacedPartial` (:842), `scopeStillLive` (:994),
`questExitFace` / `questExitVerdict` (:1057, :1131), `retireUnansweredRun` (:1192), `retryGraphProjection`
(:1998), `retrySourceSave` (:2069), `resumeSession` (:3588) and `discardPartial` (:3872). A fluency lane also sits
in the same hook (`recordFluencyAttempt` :3389 … `endFluencySession` :3470). `grep -cE "useState|useRef"` gives
**55** state/ref sites and `grep -cE "useCallback|useEffect"` gives **25**.

**`ARCH-12` is still open on this file.** The quest-end mastery write reads and writes `skillSnapshots` inline
(`doc(skillSnapshotsCollection(run.familyId), run.childId)` at :2594, followed by a hand-built
`newPrioritySkills` merge). Only an adjacent write (:2731) goes through `writeSnapshotUpdate`. CLAUDE.md lists
`skillSnapshots` as a "write only via the central `skillSnapshotWrites.ts`" invariant, so this is drift on a
protected rail, and it is now buried 2,600 lines into the largest file in the repo.

**Severity P2, band 1.** **Proposed action, three separable steps, in this order:**
1. **`ARCH-12` first.** Route the :2594 quest-end merge through `skillSnapshotWrites.ts`. This step touches the
   `skillSnapshots` rail, so it is **propose-and-confirm**: a run drafts it and stops for the owner.
2. Lift the save/recovery lane into `useQuestSaveRecovery`. The pure halves already live in `questSourceWrites.ts`,
   `questSaveCopy.ts` and `questRun.ts`, and the lane is pinned by `useQuestSession.saveRecovery.test.tsx`
   (2,801L). The extraction must keep that suite green **unchanged**.
3. Lift the fluency lane into `useFluencySession`.

### 1.2 Build Studio landed one 3,576-line component (`ARCH-57`)

`src/features/build-studio/BuildStudioEditor.tsx` is new at **3,576L**, the third-largest file in the repo. It has
**one** component, `BuildStudioEditor`, from :444 to :3562, with **97** hook sites (`grep -cE
"use(State|Ref|Effect|Callback|Memo)\("`). That is the `ARCH-55` (`LogWorkCard`) shape at twice the size. The
lane as a whole is the window's largest directory delta: `src/features/build-studio` plus `core/firebase/buildStudio*`
plus `functions/src/blockMuncherAsk`. Pure modules exist (`arcadeBridge.ts`, `buildStudioCreditProof.ts`,
`buildStudioPendingStore.ts`, `buildStudioScope.ts`) and are tested; the component holds the React binding of the
save/pending/download state machine **and** the iframe bridge.

**Severity P3, band 1.** It is well tested (32 source / 29 test files per `census:arch-audit`), and it sits next to
the **owner-authorised automatic `hours` credit** (CLAUDE.md, "Automatic Build Studio credit"). **Proposed:**
design-first read, then `useBuildStudioSave` / `useArcadeBridgeSession` hooks. The credit writer
`buildStudioHoursCreditWrites.ts` (+1,097L) is **not** to be touched by a decomposition: the owner's exemption
covers its existing behaviour only.

**Watch (no row):** Stonebridge landed several large files at once — `StonebridgeVillage.tsx` +1,108,
`useStonebridgeProgress.ts` +827, `StonebridgePage.tsx` +748 and `LocationScenes.tsx` +716 (all from
`census:arch-audit`). None is past 1,500L yet. `usePlannerAskHandoff.ts` is new at **+1,274** and
`EvaluateChatPage.tsx` grew **+647** to 1,888. Both are worth a look next cycle.

### 1.3 Bundle: 4,741 kB — the `FIX-253` gain is gone (`ARCH-58`)

`npx vite build` → `index-*.js` **4,741.00 kB / 1,417.75 kB gzip**. The trail, all from earlier audits' own
build output: 4,619.20 kB before `FIX-253` → 4,227.44 kB after it (2026-09-27) → 4,349.72 kB (2026-10-18) → 4,741.00
kB now. **That is above the pre-`FIX-253` figure.** `grep -c "lazy(" src/app/router.tsx` → **0**. Every route,
including `/build-studio`, `/stonebridge`, `/workshop`, `/quest` and `/books/:bookId`, is statically imported. The
build also warns that `firebase/firestore` is "dynamically imported … but also statically imported", so the few
dynamic imports in the app split nothing.

`ARCH-05` and `ARCH-08` describe the general problem. The new fact is that **the two new lanes are
kid-only, opt-in surfaces that a parent opening Today pays for on every load.** That makes them the cheapest
first split: they are leaf routes, the AppShell does not reference them, and they do not block `ARCH-08`
(`AvatarThumbnail` → `three`).

**Severity P2, band 1.** **Proposed `PROMPT_FIX` (not built):** `React.lazy` + `Suspense` for exactly three routes —
`/build-studio`, `/stonebridge`, `/workshop` — with one shared route-level fallback. Measure the main-chunk delta in
the same build and state it. Add a source test that those three route elements stay lazy, in the
`firestoreRulesGate.invariant` style, so a later edit cannot re-inline them silently. Leave `/avatar` and the
`three` split to `ARCH-08`.

### 1.4 Test coverage

`census:arch-audit` lists 5 feature directories with 0 test files: `auth`, `login`, `not-found`, `planner` and
`ui-preview`. Each holds one source file, and each is a shell or redirect. **The real coverage gap is a ratio, not a
zero:** `workshop` has **45 source / 8 test** files, by far the weakest of the large directories (compare `books`
99/130 and `today` 88/111). The eight existing Workshop tests cover the child-switch HIDE verdict
(`workshopChildSwitch.test.ts`, `WorkshopPage.childSwitch.test.ts`) and the art quota (`artCap`, `reserve`,
`useWorkshopArtQuota`). **What they leave uncovered is the compliance writer.** `workshopUtils.ts` (682L) is
imported by **no** test file (`grep -rln workshopUtils src --include=*.test.*` → nothing). It holds the Workshop's
six `log*Hours` functions and **19** `addDoc(hoursCollection(…))` sites (`grep -c`), the `markWorkshopPlayed` day
merge, and the game artifacts. It is also where **`UX-412`** (filed 2026-09-12, still **OPEN**) lives: all eight
date stamps in the file are `new Date().toISOString().slice(0, 10)` (`grep -n`, :52/:61/:86/:192/:255/:442/:564/:661),
which is a **UTC** date. An evening session in Central time is therefore filed on tomorrow's `hours` date and
tomorrow's day log. The app's own local-date helper `todayKey()` (`core/utils/dateKey.ts:8`) is not used here.
The proportional split (`Math.round((count / totalCards) * durationMinutes)` per bucket, :62–:64) also does not
guarantee that the per-bucket minutes sum to `durationMinutes`.
`TEST-01`'s two named gaps (`DispositionProfile.tsx`, `SkillSnapshotPage` `persist`) were not re-read this window.

**Proposed test plan (filed as `TEST-08`). It is characterisation only and must change no behaviour:**
1. **Pin `workshopUtils`' hours writes as they are today.** Mock `addDoc` and assert, for each of the six `log*Hours`
   functions, the rows written (subject bucket, minutes, notes). Include the no-cards → all-Art branch and the
   60/40 card-game split. Add a case where three equal buckets of a 10-minute session write 3 + 3 + 3, so the
   rounding behaviour is *recorded* rather than discovered later.
2. **Pin the date source**, with a fake clock at 20:00 America/Chicago. The test **records** today's UTC behaviour
   so that the `UX-412` fix, which is a change to *which day* hours count on and therefore stops for the owner,
   arrives as a one-line diff against a suite that already shows the before and after.
   Both rails (the rounding and the date) are `hours`, so this row **tests and does not fix**.

---

## Step 2 — Data model coherence

- **WorkbookConfig → ActivityConfig (`ARCH-06`).** `census:arch-audit` reports **324 ActivityConfig refs in 81
  files and 38 WorkbookConfig refs in 12 files**. Only **two** of those files still *read the legacy collection*
  (`grep -n workbookConfigsCollection`): `migrateActivityConfigs.ts:444` (the one-way converter) and the data-review
  export (`dataReviewExportLoader.ts:286`, which reports what is stored). The rest are the `workbookConfigId`
  *field* on checklist rows, which is not legacy. Server side, `contextSlices.ts:47` still says the `workbookPaces`
  slice keeps a legacy fallback "temporarily". **Judgment:** the client migration is effectively complete. The
  remaining step is to retire the server fallback in `workbookActivityConfigBackfill.ts`, which is a data decision
  for the owner (it needs evidence that no active family still depends on it). No new row; `ARCH-06` stands.
- **Collections.** This window added `buildStudioVersions`, `settings/buildStudio_{childId}`,
  `buildStudioCreditJobs`, `stonebridgeProgress` and `guidedEvaluationSources`, among others. Each new one is
  documented in CLAUDE.md's table with a single named writer. No overlap with an existing collection was found.
  The pattern holds: **one writer module per collection, create-only/transactional where identity matters.**

## Step 3 — AI prompt quality

- `TASK_CONTEXT` (`contextSlices.ts:72`): **`plan` loads 19 slices and `shellyChat` loads 17.** `plan` loads both
  `workbookPaces` and `activityConfigs`, and both read `activityConfigs` in different shapes. That may be the
  same curriculum told twice. It is **unmeasured**: no committed script prints a rendered prompt's size per
  slice. **Proposed (`DOC-32`, a small tooling row):** a `census:prompt-size` script that renders each
  `TASK_CONTEXT` entry against a fixture family and prints characters per slice. Prompt bloat is invisible until
  something like that exists.
- `buildQuestPrompt` is **258** lines (`awk` over `chat.ts` from `function buildQuestPrompt` to its closing
  brace), down from the 519L `ARCH-01` measured. `chat.ts` itself is flat (+23).
- Charter reach was not re-verified this window. The `chat`/`generate`/`foundationsReview` entries carry
  `charter`; `analyzePatterns` does not, which is unchanged and already known.

## Step 4 — Tech debt triage

**Got worse:** `useQuestSession.ts` (2,275 → 4,205), the bundle (4,227 → 4,741 kB), `KnowledgeMinePage.tsx`
(788 → 2,227), and `EvaluateChatPage.tsx` (1,241 → 1,888).
**Unchanged:** `PlannerChatPage.tsx` (`ARCH-02`, +107 to 4,049; **unaddressed for an eighth cycle**), `chat.ts`,
`evaluate.ts`, `WorkshopPage.tsx`, `contextSlices.ts`, `TodayChecklist.tsx`.
**Resolved themselves:** the three `useQuestSession.ts` `exhaustive-deps` lint warnings.

**CLAUDE.md's Known Technical Debt section is stale.** It still lists `PlannerChatPage` at 3,942L,
`useQuestSession` at 2,275L and the bundle at 4.23 MB, and it does not mention Build Studio. That section is
human-owned project instruction, so this run **files it (`DOC-31`) rather than editing it.** `MASTER_OUTLINE.md`
is still **v16 (July 16)** and is part of the same row.

### The one thing to fix this month

**`ARCH-58`, the three-route lazy split.** It is the only item that is mechanical and fully reversible, touches
no protected rail, and every user feels it on every load. A run can measure its benefit in the same build that
ships it. `ARCH-56` is larger and more valuable long-term, but its first step (`ARCH-12`) needs an owner decision
on the `skillSnapshots` rail, so it cannot be this month's autonomous fix.

---

## Ledger rows filed by this audit

- `ARCH-56` — `useQuestSession.ts` 4,205L; save/recovery and fluency seams; the `ARCH-12` raw write at :2594.
- `ARCH-57` — `BuildStudioEditor.tsx` 3,576L, one component, 97 hook sites.
- `ARCH-58` — main bundle 4,741 kB, above the pre-`FIX-253` figure; three-route lazy split proposed.
- `TEST-08` — `workshopUtils.ts` (six `log*Hours`, 19 `hours` writes, `UX-412`'s UTC dates) has no test; characterisation tests proposed.
- `DOC-31` — `HEALTH_REPORT.md`, `MASTER_OUTLINE.md` and CLAUDE.md's tech-debt section are stale against this census.
- `DOC-32` — no committed prompt-size census; `plan` reads `activityConfigs` through two slices.

## Ready-to-paste fix prompts

**Prompt A — `ARCH-58` (recommended this month):**
> Read `docs/review/prompts/PROMPT_FIX.md` and run it against `ARCH-58`. Convert exactly the `/build-studio`,
> `/stonebridge` and `/workshop` route elements in `src/app/router.tsx` to `React.lazy` with one shared
> `Suspense` fallback. Change no other route. Run `npx vite build` on `origin/main` and on your branch in the same
> environment and state both main-chunk figures (raw and gzip) in the PR body. Add a source test that fails if any
> of the three is statically imported again, with a positive control. Do not touch `AvatarThumbnail` / `three`
> (`ARCH-08`).

**Prompt B — `ARCH-56` step 1 (`ARCH-12`), propose-and-confirm:**
> Read `docs/review/prompts/PROMPT_FIX.md` and run it against `ARCH-56` step 1 (`ARCH-12`). In
> `src/features/quest/useQuestSession.ts`, the quest-end mastery write (~:2594) reads and merges `skillSnapshots`
> inline. Draft the change that routes it through `src/features/evaluate/skillSnapshotWrites.ts`. **Stop for the
> owner's decision before writing:** `skillSnapshots` is a propose-and-confirm rail. The proposal must show, by
> test, that the stored document after a quest is byte-identical before and after the change for each finding
> status (`mastered` / `emerging` / `not-yet`). Include a positive control that fails if the merge drops a priority
> skill.
