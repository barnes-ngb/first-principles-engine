# Architecture Audit — 2026-12

> **Type:** Monthly deep audit (scheduled run).
> **Auditor:** Claude Code · **Date:** 2026-12-20
> **Branch:** `claude/brave-feynman-8fk72g` · **Prompt:** `docs/review/prompts/PROMPT_ARCH_AUDIT.md`
> **Rule:** inspect / validate / propose only — no structural fixes applied; mechanical doc/ledger
> corrections only.
> **Prior audit:** `ARCHITECTURE_AUDIT_2026-10-25.md` (window end `65ee1ab`).
> **Window covered:** `65ee1ab` → `8a658dd` (`origin/main` when this run started, 2026-12-20) —
> **355 files, +108,206 / −2,377** (`git diff --shortstat 65ee1ab..origin/main`). This is the largest
> window the series has recorded, roughly twice the 10-25 window. The commit count
> (`git log --oneline 65ee1ab..origin/main | wc -l` → **232**) over-counts: the window's PRs were landed
> as several near-identical commits each (e.g. six commits titled *"feat(build-studio): add a private
> Arcade change and save loop"*), so the tree diff is the honest size.
> Headline: an eight-week window with no audit in it. It brought **Build Studio** (a MakeCode Arcade editor
> for the children, its automatic `hours` credit for Apple Dash and Lantern Cove, and the *Block Muncher Ask*
> callable that files a child's idea as a public GitHub issue), the **Stonebridge village** (map, places,
> hero, Library return, Mine invitation) and a run of **Knowledge Mine / guided-evaluation save-and-identity
> hardening** (`UX-491`…`UX-497`). Baseline green. Two findings dominate Band 1: **`useQuestSession.ts`
> nearly doubled (2,275 → 4,205L)** and **`BuildStudioEditor.tsx` arrived at 3,576L as one component**.
> The main bundle grew **+352.60 kB**, the largest single-window growth recorded, still with no route-level
> splitting.

---

## Step 0 — Baseline

All run in this environment on a fresh `npm ci` of the tree at `8a658dd`:

```
npm run lint                      → 0 errors, 2 warnings
npx tsc -b                        → CLEAN
npx vitest run                    → 913 files, 14,467 passed + 1 skipped, 0 failing
cd functions: npm run lint        → CLEAN
cd functions: npx tsc --noEmit    → CLEAN
cd functions: npm test            → 83 files, 1,956 passed, 0 failing
npm run build                     → dist/assets/index-*.js  4,741.00 kB │ gzip: 1,417.75 kB
node scripts/check-docs-alignment.mjs → HARD passed, 12 SOFT warnings; [ledger-status] PASS
```

**Baseline: GREEN.** Change since 10-25: root **790 → 913 files, 11,638 → 14,467 tests**; functions
**79 → 83 files, 1,808 → 1,956 tests**. Lint warnings **4 → 2**: the three `useQuestSession.ts` warnings
are gone. The `StickerLibraryTab.tsx:374` `exhaustive-deps` warning from 10-25 remains. One new warning
is an **unused `eslint-disable` directive** at `src/features/shelly-chat/usePlannerAskHandoff.ts:731`. It is
a one-line deletion for the next run that touches that file. It is noted here and does not get a ledger row.

**Bundle: 4,388.40 kB → 4,741.00 kB (+352.60 kB), gzip 1,313.17 → 1,417.75 kB (+104.58 kB).**
`grep -c "lazy(" src/app/router.tsx` → **0**. In the whole app, `grep -rn "lazy(() => import" src` (non-test)
finds one site: `VoiceInput` inside `BlockMuncherAskCard.tsx:53`.

## Step 0.5 — Lenses

- **Learning-loop integrity:** see 2.2. Two of the weak links named in `PROCESS_OVERVIEW.md` (iii) got
  work this window. *Lincoln doing Knowledge Mine only ~weekly*: the village now has a door into the Mine
  (`UX-493`, `stonebridge/StonebridgeMineInvitation.tsx`, `mineInvitation.ts`). *Knowledge Mine too
  limited*: a checked addition question was piloted from a Mine suggestion (`UX-495`,
  `quest/mineAdditionProbe.ts`, `mineAdditionPilot.ts`). Neither is a whole new level band. The
  sparse-upload-day link and the learning-map under-reporting link were not touched.
- **Multi-kid generality:** `npm run census:arch-audit -- --base=65ee1ab` → **17 name-literal sites in 15
  files**, identical to 10-25. I grepped the window's added non-test lines for `=== 'lincoln'|'london'`,
  `name.toLowerCase() ===` and `isLincoln`. Two kinds of hit came back. (1) `isLincoln` used for **fonts and
  colours** in ten `stonebridge/` files (e.g. `StonebridgeMissionCard.tsx`; count from the same `git diff`
  filtered to `+++` headers above an added `isLincoln` line). This is cosmetic, which the
  operating model allows. (2) A **profile → child match by name**:
  `c.name.toLowerCase() === entry.name.toLowerCase()` at `core/hooks/useActiveChild.ts:100`
  (`profileOwnChildId`) and `core/hooks/useChildren.ts:61`. The comparison is not new. It was extracted
  from the existing resolution so that `profileChildResolved` could report it. This is the long-known
  `ARCH-15` identity coupling, carried forward unchanged. **One new consequence to note, with no row:**
  Build Studio's child access needs `profileChildResolved`, so a child whose `children` document was
  renamed away from the profile's constant name fails **closed** out of Build Studio. That is the safe
  direction, and it is the same coupling.
- **MO→TX:** no new MO hardcoding (4.4).

---

## Step 1 — Architecture & tech debt (Band 1)

### 1.1 Files ≥ 1,500L — **22** (was 19)

`census:arch-audit` prints 22 production files ≥ 1,500L out of 1,060 scanned. Since 10-25, **four joined**
and **one left**. Joined: `BuildStudioEditor.tsx` (new), `KnowledgeMinePage.tsx` (788 → 2,227),
`EvaluateChatPage.tsx` (1,241 → 1,888) and `books/useBook.ts` (987 → 1,585). Left: `DevAdminTab.tsx`
(1,530 → 1,475). Sizes now, with the 10-25 figure in brackets (old figures from `git show 65ee1ab:<path> | wc -l`):

| File | Lines now | 10-25 |
|---|---:|---:|
| `quest/useQuestSession.ts` | **4,205** | 2,275 |
| `planner-chat/PlannerChatPage.tsx` | 4,049 | 3,942 |
| `build-studio/BuildStudioEditor.tsx` | **3,576** | new |
| `functions/src/ai/chat.ts` | 3,131 | 3,129 |
| `books/BookEditorPage.tsx` | 2,505 | 2,433 |
| `quest/KnowledgeMinePage.tsx` | **2,227** | 788 |
| `functions/src/ai/evaluate.ts` | 2,106 | 2,106 |
| `records/dataReviewExport.logic.ts` | 2,052 | 1,966 |
| `avatar/MyAvatarPage.tsx` | 1,983 | 1,897 |
| `today/TodayPage.tsx` | 1,958 | 1,982 |
| `workshop/WorkshopPage.tsx` | 1,928 | 1,928 |
| `functions/src/ai/tasks/shellyChat.ts` | 1,919 | 1,919 |
| `progress/CurriculumTab.tsx` | 1,899 | 1,888 |
| `evaluate/EvaluateChatPage.tsx` | **1,888** | 1,241 |
| `today/TodayChecklist.tsx` | 1,841 | 1,841 |
| `records/RecordsPage.tsx` | 1,741 | 1,614 |
| `today/LogWorkCard.tsx` | 1,683 | 1,683 |
| `planner-chat/chatPlanner.logic.ts` | 1,682 | 1,682 |
| `functions/src/ai/contextSlices.ts` | 1,638 | 1,638 |
| `avatar/VoxelCharacter.tsx` | 1,611 | 1,606 |
| `books/useBook.ts` | **1,585** | 987 |
| `shelly-chat/useShellyChatActions.ts` | 1,506 | 1,506 |

The standing judgments (`ARCH-01`…`04`, `ARCH-44`, `ARCH-50`, `ARCH-51`, `ARCH-54`, `ARCH-55`) carry forward.
The census proves size, not cohesion. **`ARCH-02` is unaddressed for an eighth consecutive cycle**, and
`PlannerChatPage.tsx` grew **+107L** this window (the planner→Ask handoff), after six line-flat cycles.

### 1.2 `quest/useQuestSession.ts` 2,275 → 4,205L (+1,930) and `KnowledgeMinePage.tsx` 788 → 2,227L — `ARCH-04` escalated (`ARCH-56`)

`git log --oneline 65ee1ab..origin/main -- <file> | wc -l` → **19** commits on each file. They come from the
`UX-494`…`UX-497` save/retry/exit-guard runs and the `UX-495` addition pilot. Evidence for the hook:

- One exported hook, `useQuestSession`, runs from **line 593 to the end of the file**. That is about
  3,600 lines in one function.
- It has **44** `useState/useRef/useEffect/useCallback/useMemo` sites (`grep -cE`).
- Its largest callbacks by start line: `startQuest` :1247 → `bankAnswerReward` :1910 (~660L);
  `endSession` :2293 → `submitAnswer` :2879 (~590L); `submitAnswer` ~310L; `resumeSession` :3588 →
  `discardPartial` :3872 (~280L).

The window's own work already lifted pure halves out: `questRun.ts` (+412), `questSourceWrites.ts` (+285),
`questSaveCopy.ts` (+278), `mineAdditionProbe.ts` (+509). So, as with `ARCH-55`, what is left in the hook is
the React binding, but here it is at **twice** the size `ARCH-04` was filed against.

`KnowledgeMinePage.tsx` is one default component from line 187 to the first helper component at line 1644
(~1,450L). Its render starts at line 1482. The page also holds five presentational sub-components
(`MineTripExit`, `MineTripSuggestion`, `QuestCard`, `RecoveryNotice`, `ResumeCard`, lines 1644–2227). These
can move to their own files with no behaviour change.

**Severity P2, band 1.** The file carries every Knowledge Mine write rail: `hours` (three `addDoc` sites at
:2548 / :3512 / :4069, unchanged in count — the same three as at `65ee1ab`), `xpLedger`, `skillSnapshots`,
`learnerModels`, `days` and `evaluationSessions`, plus the `UX-339` BIND contract that the child-switch census
row describes. It is now the largest production file in the repo.

**Proposed action:**
1. **Zero-risk first slice (not a decomposition):** move `KnowledgeMinePage.tsx`'s five trailing
   presentational components to their own files.
2. **Then a design-first read** that splits the hook into three, without changing what it writes:
   - `useQuestSaveRecovery` — the source-save / retry / exit-verdict group: `publishSourceSave`,
     `retireReplacedPartial`, `questExitFace`, `questExitVerdict`, `retrySourceSave`, `discardPartial`;
   - `useFluencySession` — `recordFluencyAttempt`, `requestNewFluencyPassage`, `endFluencySession`;
   - the core question loop.

   The split must be asserted by the existing `useQuestSession.childSwitch` / `.saveRecovery` / `.minePilot`
   tests, not eyeballed.

Not for `PROMPT_FIX` until the owner wants it. Filed as `ARCH-56`.

### 1.3 `build-studio/BuildStudioEditor.tsx` — new at 3,576L, one component (`ARCH-57`)

Landed in this window across **25** commits (`git log --oneline … | wc -l`). Evidence:

- **One** default component, `BuildStudioEditor`, runs from line 444 to line 3562 (~3,100L).
- It has **97** hook sites (`grep -cE "use(State|Ref|Effect|Callback|Memo)\("`), the most of any file
  in the repo that this audit measured.
- Its render begins at line 2679 (~880L of markup).

Its named handlers fall into four clean groups:

- **bridge / attempt:** `putAttempt`, `beginAttempt`, `checkSourceNow`, `writeIsInFlight` (:663–:930);
- **save / capture / recovery:** `commit`, `freezeForSave`, `handleSave`, `handleRetrySave`,
  `handleSaveCaptured`, `handleDiscardPending`, `handleDownload*`, `applyReplace` / `requestReplace`,
  `handleRecoveryFile` (:1319–:2032);
- **challenges:** `handleChallengeHear` … `handleChallengeShow`, `recordPlayRequest` (:2071–:2146);
- **spoken reflection note:** `newNoteFor`, `putDraft`, `commitNote`, `handleSaveNote`,
  `handleSaveHeldNote`, `discardDraft`, `handleSaveWordsAtRisk` (:2200–:2507).

The pure halves already exist beside it: `arcadeBridge.ts`, `buildStudioPendingStore.ts`,
`buildStudioChallenges.ts`, `buildStudioChallengeAttempt.ts`, `buildStudioExport.ts`. Four test files pin
the component (`BuildStudioEditor.behavior` / `.challenge` / `.lanternCove` / `buildStudioEditor.source`).

**Severity P3, band 1.** It is a child-facing editor whose save path creates the version **and** the credit
job in one transaction (`buildStudioVersionWrites.ts`). That is the owner's narrow automatic-`hours`
exception, so the ordering in the component is load-bearing.

**Proposed action:** a design-first read, then lift the four groups into `useArcadeAttempt`,
`useBuildStudioSave`, `useBuildStudioChallenges` and `useBuildStudioNote`, leaving the editor as markup.
Same discipline as `ARCH-55`. Filed as `ARCH-57`.

### 1.4 Two pre-existing files crossed 1,500L (`ARCH-58`)

- **`evaluate/EvaluateChatPage.tsx` 1,241 → 1,888 (+647).** The `UX-491`/`UX-492` identity-binding and
  source-retention work split it into `EvaluateChatPage` (:280), `EvaluateVisit` (:393) and `EvaluateDraft`
  (:539 to the end, ~1,350L). That is a sound first cut, and `EvaluateDraft` is now the tangled part.
  `EvaluateDraft` holds an `hours` write (`addDoc(hoursCollection…)` at :677), so the same caution applies as
  for 1.2.
- **`books/useBook.ts` 987 → 1,585 (+598).** It holds four exported hooks (`useBook` :415, `useBookshelf`
  :1258, `useDraftBook`, `useCompletedBook`) plus the reader-session `hours` lane (`logBookHours` :330, two
  `addDoc` sites :341/:351). The `UX-484`/`UX-487`/`UX-488` shelf-read and reader-session work grew it.
  Splitting `useBookshelf` (~270L) into its own file is mechanical.

**Severity P3, band 1.** **Proposed action:**
1. Move `useBookshelf` and the two small hooks out of `useBook.ts`. This is a mechanical move that the
   `UX-353` unmount-order test (`useBook.unmountOrder.test.ts`) must still pass.
2. Do a design-first read of `EvaluateDraft`.

Filed as `ARCH-58`.

**Watch (no row):**
- `shelly-chat/usePlannerAskHandoff.ts`, **1,274L**, new, one hook with 33 hook sites.
- `functions/src/blockMuncherAsk/service.ts`, **1,156L**, new.
- `stonebridge/StonebridgeVillage.tsx`, **1,108L**, new.
- `core/firebase/buildStudioHoursCreditWrites.ts`, **1,097L**, new. A single-concern transactional writer is
  cohesive by nature.

### 1.5 Drift — files that moved > 150L

`census:arch-audit -- --base=65ee1ab` → **89** files with |net delta| > 150L, all of them additions. Most
are new modules in four new lanes: `build-studio/` (32 source files), `avatar/stonebridge/`,
`functions/src/blockMuncherAsk/`, and the planner→Ask handoff. Pre-existing files that crossed the line are
the ones in 1.2 and 1.4, plus `progress/FoundationsTab.tsx` (+440), `books/BookReaderPage.tsx` (+411),
`shelly-chat/ShellyChatPage.tsx` (+277), `books/BookshelfPage.tsx` (+211), `foundations/questTargeting.ts`
(+208), `shelly-chat/useShellyChatFlows.ts` (+179) and `quest/questModelSync.ts` (+179). None is silent:
each traces to a ledger-recorded `UX-`/`FEAT-` row in the window.

### 1.6 Bundle (`ARCH-05` / `ARCH-08`) — largest regression recorded, split still unbuilt

The main chunk is **4,741.00 kB** (Step 0), **+352.60 kB** in one window. `lazy(` in `router.tsx` → **0**, and
`router.tsx` has 37 `import` lines (`grep -c "^import"`; 34 on 10-25). **The new, concrete candidate:**
`/build-studio` is statically imported (`router.tsx:36–37`, `BuildStudioPage` +
`RequireBuildStudioAccess`), yet it opens only for a child with the per-child opt-in
`settings/buildStudio_{childId}`. Every other user downloads the whole Build Studio lane on first load. The
Arcade editor itself is an iframe to `arcade.makecode.com` (`arcadeBridge.ts`), so the shipped cost is this
repo's own code. `/stonebridge` (`router.tsx:27`) is the second new statically-imported route.

**This audit does not assert a reduction figure.** No chunk graph was produced. Source bytes
(`du -cb`: build-studio non-test **535,519 B**, stonebridge non-test **468,253 B**) are comment-heavy and are
not a minified size. **Proposed action, unchanged in kind from 10-25 but now with a named first target:**
produce the measured chunk graph, then `React.lazy` `BuildStudioPage` behind its existing access gate. That
needs no Three.js decision (`ARCH-08`) and is the cheapest split available. This is an architectural decision
for the owner, so it is not done here.

### 1.7 Test coverage (`TEST-01`)

`census:arch-audit` → **5** feature directories with 0 test files, the same five as before (`auth`, `login`,
`not-found`, `planner`, `ui-preview`). `auth` and `planner` are tracked as `TEST-07`. The new lane is well
covered: `build-studio` has **32 source / 29 test** files. `workshop` is still **45 / 8** and `monthly-review`
**15 / 7**, so neither moved for a third cycle. The 10-04 recommendations still stand as the highest-value
additions:

1. a `workshop` reducer/guard test;
2. a `monthly-review` publish/photo-selection test.

### 1.8 `ARCH-06` / `ARCH-43` / `ARCH-07`

`census`:
- ActivityConfig refs: **324 (81 files)**, was 309 (78).
- WorkbookConfig refs: **38 (12 files)**, identical.
- Name-literal sites: **17 (15 files)**, unchanged; `ARCH-43` stays OPEN.

Migration completion is still not a drive-by. `grep -rn "TODO.*ARCH-07" src functions/src` → nothing, so there
is no newly removable ladder TODO.

---

## Step 2 — Functional / UX loop (Band 2)

### 2.1 "Where is Lincoln" (`FUNC-01`) — no new authority

I compared non-test files that reference `learnerModels` (`learnerModelsCollection|learnerModelDoc|…`) at
`65ee1ab` and now (`comm -13`): **no new file**. The window's Mine and evaluation work changed existing
writers (`questModelSync.ts` +179, `questTargeting.ts` +208, `progress/conceptOverride.ts` +185) and added
`guidedEvaluationSources` as an immutable record of a finalized finding. That record is listed in
`CLAUDE.md`'s collection table. No second answer to "what Lincoln knows" was created.

**`DOC-29` re-verification.** Its half (2), the stale `CHAT_TASKS` count, was closed by `DOC-28` (PR #1917).
`CLAUDE.md:661` and `MASTER_OUTLINE.md:552` both say 22, and `census:arch-audit` prints 22. Its half (1)
still stands: neither `DECISION_FUNC-01_source_of_truth.md` nor `FUNC01_AUTHORITY_TRACE_2026-10.md` names
`programCompletionWrites.ts` (`grep` → nothing). `DOC-27` re-labelled the decision doc's table as historical
and points to the trace, so the trace is now the place that owes the row. `DOC-29` stays OPEN, and its row is
not rewritten.

### 2.2 Loop integrity — a Build Studio save → `hours` → Records

I traced it end to end:

1. A child saves an eligible Apple Dash / Lantern Cove version.
2. `buildStudioVersionWrites.ts` creates the immutable version **and** a `buildStudioCreditJobs` document in
   one transaction (:293).
3. `useBuildStudioAutoCredit` (mounted by `BuildStudioAutoCredit`) works the job through
   `buildStudioHoursCreditWrites.ts`. It writes one `hours` row at a deterministic id (`creditHoursId`) plus
   a permanent receipt and a per-day cap document. The row is dated by the version's server acceptance
   instant in the family zone.
4. Records folds the row through the unchanged `collectHoursContributions` (4.1).

**The loop closes with no dead end.** The worker is mounted in **both** places a credit can matter:
`BuildStudioPage.tsx:254` and `records/BuildStudioHoursCard.tsx:181`. So a job created on a tablet is settled
the next time the parent opens Records, and `onSettled` calls the page's refresh. Because the row's date is
the save's and not the processing time's, a late settlement still lands on the right day and week. **One
property to state rather than assume:** between a save and the next opening of either page, the pending job
is invisible to the parent. That is the owner-accepted "client workflow" in `CLAUDE.md`, and it is correctly
documented there.

### 2.3 Shelly's path / no-shame

The window's new save-recovery copy (`quest/questSaveCopy.ts`, the Build Studio `earlierCopyLine`) is factual
(*"A save called … did not finish"*) and offers a retry. It assigns no blame. No shame language was found in
the window (3.1). No finding.

### 2.4 Kid voice-first

- **Build Studio:** `BuildStudioEditor` imports `VoiceInput` (:112) and `useTTS` (:121), and challenges have a
  *Hear* control (`handleChallengeHear`).
- **Block Muncher Ask:** offers dictation beside both typed questions (`BlockMuncherAskCard.tsx:424` / :450).
- **Stonebridge:** thank-you replays speak (`UX-476`).

Taps-over-typing holds on all three. Not re-walked on a device.

---

## Step 3 — Pedagogy & ethos (Band 3)

- **Pace/pressure language:** I scanned the window's added non-test lines for
  `behind|catch up|falling|on track|quota|streak|you should|overdue`. Every hit is non-pedagogical:
  - `quota` is the Block Muncher Ask **weekly admission** cap, and its copy reads *"That is the most ideas for
    this week. Try again later."*, which is a courtesy limit and not a target;
  - *behind* and *falling* appear in code comments and the scene art;
  - `faster-falling-rock` is a Build Studio challenge id;
  - `streakDays` appears only where the window **re-plumbed** an existing field through `questRun.ts`.

  **Clean.** Observation, not a new row: the kid-facing *"N day streak!"* on the Mine intro
  (`KnowledgeMinePage.tsx:1459`, a breakable streak from `questAdaptive.calculateStreak`) predates the
  window (it was at line 447 of the 788L file). It is the same mechanic that
  `FIRST_PRINCIPLES_ALIGNMENT.md`'s measurement-sensitivity list already names as a **rework candidate** for
  `QuestSummary.tsx`. That list could add the intro surface next time it is touched. It remains the owner's
  open per-surface question.
- **Diamonds-not-scores:** Build Studio challenges record attempts and predictions, not scores. A saved
  version awards nothing (`CLAUDE.md` `buildStudioVersions` row). No new scoring surface.
- **Charter reach:** the `CHAT_TASKS` registry size is still **22** (`census:arch-audit`). The new callable
  `blockMuncherAsk` makes **no** model call (`grep -l "callClaude|anthropic|openai"
  functions/src/blockMuncherAsk` → nothing), so it owes no charter preamble. The `analyzePatterns` gap is
  unchanged and tracked under `DOC-04`.

**No new Band 3 findings.**

---

## Step 4 — Data integrity & compliance (Band 4)

### 4.1 `DATA-01` — holds

`grep -rn "computeHoursSummary(" src functions/src` (non-test) → the same five real call sites as 10-25
(`RecordsPage.tsx:595` — moved from :481 by the file's growth, `dataReviewExport.logic.ts:1549`,
`useWeekHours.ts:40`, `weekBySubject.ts:418`, `weekRibbon.logic.ts:320`) plus the one comment line
(`MonthlyTrend.tsx:27`). `git diff --stat 65ee1ab origin/main -- functions/src/shared/hoursContributions.ts
src/features/records/records.logic.ts` is **empty**, so neither the counting rule nor the fold moved.
`npm run census:time-ledger` lists **8** consumers of the shared counting path. **The authoritative
core-hours figure is not recomputed:** it is a fold over live Firestore documents, which this environment
cannot read. The last recorded figure (598.73 h core, `ARCHITECTURE_AUDIT_2026-05.md`) is history, and the
owner's live reading is the authority.

### 4.2 `DATA-02` — still NEEDS-DATA

`2026-12-20 − 2026-07-01 = 172` days past the freeze window. It needs a live Firestore export and the owner.

### 4.3 `DATA-13` — unchanged

`grep -n "Missouri" src/features/records/records.logic.ts` → lines **1046 / 1073 / 1120 / 1150**, the same as
10-25. `records.logic.ts` is untouched in the window.

### 4.4 MO→TX lens

`grep -rlE "Missouri|'MO'|MO_" src functions/src` (non-test) → the same six files as 10-25. There is no new
hardcoding. Build Studio credit dates read the family root `timeZone` rather than assuming
`America/Chicago`, which is the state-neutral direction.

### 4.5 Additive-hours invariant — one new writer, correctly shaped and registered

I compared non-test files using `hoursCollection(` at `65ee1ab` and now (`comm -13`). Exactly **one** file is
new: `core/firebase/buildStudioHoursCreditWrites.ts`, the owner-approved automatic Build Studio credit. Its
shape:

- one row per credited version, at a **deterministic** id, so a retry addresses the same document;
- whole 15-minute credits under a 240-minute child/day cap shared across the two games;
- a permanent receipt, so a parent-corrected or removed row is never re-credited.

It is registered in `TIME_AND_EVIDENCE_LEDGER_CENSUS_2026-09.md:227` and folds through the unchanged
`collectHoursContributions`.

The other `hours` lanes touched this window kept their arithmetic. The Knowledge Mine sites are still three
and still use the 5-minute bucket and floor, now bound to the run's child (`run.childId`). The reader lane
(`useBook.ts` :341/:351, `BookReaderPage.tsx:104`) is now dated by the local session end (`UX-488`) and owned
by the committed reader (`UX-487`). **Invariant holds.**

### 4.6 `firestore.rules`

`git diff --stat 65ee1ab origin/main -- firestore.rules storage.rules firestore.indexes.json` is **empty**.
The three new `blockMuncherAsk*` top-level collections depend on the rules file's **global deny** for being
Admin-only (`functions/src/blockMuncherAsk/records.ts` header), and a test reads the rules file to assert
that. The Build Studio credit collections live under `families/{familyId}/` and use the existing owner rule.

### 4.7 Documentation drift in `CLAUDE.md` (`DOC-31`)

This window added data and a function that `CLAUDE.md` does not describe:

1. **`blockMuncherAsk`** is exported from `functions/src/index.ts:25` (the window's only change to that file).
   `CLAUDE.md`'s *Cloud Functions* heading still lists the pre-window set, and the `fileFeatureRequests`
   bullet still says it is *"The only code path in the repo that talks to the GitHub API"*. That is no longer
   true: `functions/src/blockMuncherAsk/githubPort.ts` creates and labels issues on `api.github.com` with an
   installation token.
2. Three new family-scoped collections have no row in the *Firestore Collections* table:
   `buildStudioCreditJobs`, `buildStudioCreditReceipts` and `buildStudioCreditDays` (the
   `*Collection` helpers in `core/firebase/firestore.ts`). The first is named in passing in the
   operating-model paragraph.
3. Three new **global** collections are absent from the *Global collections* table, which lists only
   `chapterBooks`: `blockMuncherAskGrants`, `blockMuncherAskOwners` and `blockMuncherAskRequests`
   (`blockMuncherAsk/records.ts`).
4. The *Known Technical Debt* line sizes are stale (e.g. `useQuestSession.ts (2,275L)`, now 4,205 per 1.1).

**Severity P3, band 2 (docs).** **Proposed:** add the rows and the function entry, correct the GitHub-API
sentence, and refresh the tech-debt sizes from `census:arch-audit`. Following the 10-25 precedent (`DOC-29`),
a run that edits `CLAUDE.md` is the owner's call, so this audit records the drift and does not apply it.
**Privacy note for the owner, not a finding:** that callable posts child-confirmed text to a **public**
issue. The card states this before the tap, and the build switch is off by default (`BlockMuncherAskCard.tsx`
header). It is the one path in the repo where a child's words can leave the family's storage, which is why
point 1 matters.

---

## Step 5 — Ledger and recommended actions

**Filed:** `ARCH-56` (§1.2), `ARCH-57` (§1.3), `ARCH-58` (§1.4), `DOC-31` (§4.7). `DOC-30` is skipped: it is
referenced as the renumbering run in three earlier audit headers but has no ledger row, so `max(id)+1`
across the repo is 31.

**Status re-verifications (no row rewritten):**

| Row | Status | This window |
|---|---|---|
| `ARCH-02` | OPEN | eighth cycle; +107L this window |
| `ARCH-04` | OPEN | superseded in scale by `ARCH-56` |
| `ARCH-05` / `ARCH-08` | OPEN | main chunk +352.60 kB, 0 `lazy(` |
| `ARCH-43` | OPEN | 17 sites |
| `ARCH-44` | OPEN | +86L |
| `DATA-01` | FIXED | |
| `DATA-02` | NEEDS-DATA | |
| `DATA-13` | OPEN | |
| `DOC-29` | OPEN | half (1) only |
| `TEST-01` | OPEN | workshop 45/8, monthly-review 15/7 |

**Mechanical fixes applied:** the header `Last audit` bump, the `DOCUMENT_INDEX.md` entry for this report,
and the 10-25 entry's `CURRENT → HISTORICAL` flip.

**Recommended `PROMPT_FIX` order:**
1. `ARCH-05` / `ARCH-08` — produce the measured chunk graph, then lazy-load `/build-studio` behind its
   existing opt-in gate (§1.6). The bundle has grown +510 kB across the last two audits
   (4,231.15 → 4,741.00 kB). That is the 10-25 and this audit's build lines added, not a fresh measurement.
2. `ARCH-56` slice 1 — move `KnowledgeMinePage.tsx`'s five presentational components out (zero
   behaviour change), then the design-first read of `useQuestSession`.
3. `DATA-13` — route the four Missouri literals through `stateCompliance.ts` (trivial, unblocks TX).

`ARCH-57`, `ARCH-58` and `DOC-31` are design-first or owner-call items, not fix targets yet.

*Every number above is printed by `npm run census:arch-audit -- --base=65ee1ab`, `npm run census:time-ledger`,
`npm run build`, the named `grep`/`wc -l`/`git` commands, or the test runners' own summaries. Line spans
("~660L") are the difference of two `grep -n` line numbers and are marked approximate. The window's size is
`git diff --shortstat`. The "232 commits" figure is `git log --oneline | wc -l` and is flagged above as an
over-count.*
