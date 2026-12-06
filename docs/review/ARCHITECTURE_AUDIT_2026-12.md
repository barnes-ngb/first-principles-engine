# Architecture Audit — 2026-12

> **Type:** Monthly deep audit (scheduled run).
> **Auditor:** Claude Code · **Date:** 2026-12-06
> **Branch:** `claude/brave-feynman-mbu1oe` · **Prompt:** `docs/review/prompts/PROMPT_ARCH_AUDIT.md`
> **Rule:** inspect / validate / propose only — no structural fixes applied; mechanical doc/ledger
> corrections only.
> **Prior audit:** `ARCHITECTURE_AUDIT_2026-10-25.md` (window end `65ee1ab`). No audit ran in November.
> **Window covered:** `65ee1ab` → `8a658dd` (`origin/main` when this run started, 2026-11-30 merge of
> PR #1998) — **355 files, +108,206 / −2,377** (`git diff --shortstat 65ee1ab..origin/main`), the largest
> window this series has recorded. `git log --oneline 65ee1ab..origin/main | wc -l` → **232**, an
> over-count for the same reason as last cycle (merge commits and the many identically-titled commits
> each PR carries), so the tree diff is the honest size.
> **Headline:** six weeks, four product lanes, none of them refactors — Stonebridge village
> (`UX-474`…`UX-484`, `AV-01`…`03`), reader integrity (`UX-487`/`488`), learner-state ownership
> (`UX-490`…`UX-497`: Foundations, guided evaluation, Knowledge Mine saves), and **Build Studio**
> (`FEAT-244`…`249`, `UX-498`…`502`: a private MakeCode Arcade editor, automatic hours credit, and a
> GitHub-filing "Ask" flow). Baseline **green**. The bundle grew **+352.60 kB**, still with zero
> route-level splitting. `useQuestSession.ts` nearly doubled to **4,205L** and is now the largest
> production file in the repo. Three ledger rows still claim *not pushed, no PR* for work that merged.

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

**Baseline: GREEN.** Deltas vs 10-25: root **790 → 913 files, 11,638 → 14,467 tests**; functions
**79 → 83 files, 1,808 → 1,956 tests**. Lint warnings went **4 → 2**:
the three `useQuestSession.ts` warnings are gone (the window rewrote that hook), the
`StickerLibraryTab.tsx:374` `exhaustive-deps` warning carried over from last cycle is still there, and
one is new — `usePlannerAskHandoff.ts:731`, an **unused** `eslint-disable` directive (`--fix`-able, not
filed; the next run touching the file takes it).

**Bundle: 4,388.40 kB → 4,741.00 kB (+352.60 kB), gzip 1,313.17 → 1,417.75 kB (+104.58 kB)** — more
than double last window's +157 kB. `grep -c "lazy(" src/app/router.tsx` → **0**; `grep -c "^import"
src/app/router.tsx` → **37** (was 34: `StonebridgePage`, `BuildStudioPage`, `RequireBuildStudioAccess`).

## Step 0.5 — Lenses

- **Learning-loop integrity:** the window spent most of its effort on the *saved* leg of the loop, and it
  shows — see 2.2. Two of `PROCESS_OVERVIEW.md` (iii)'s standing weak links moved: *"Lincoln does
  Knowledge Mine only ~weekly"* gained a second door (the Stonebridge Mine invitation, `UX-493`,
  `avatar/stonebridge/mineInvitation.ts`), and *"Knowledge Mine needs more levels"* gained a checked
  math item type (`UX-495`, `quest/mineAdditionPilot.ts` + `mineAdditionProbe.ts`) — a pilot, one item
  shape, not a level ladder. Sparse-upload days are unchanged.
- **Multi-kid generality:** `npm run census:arch-audit` → **17 name-literal sites in 15 files**, identical
  to 10-25. A grep of the window's added non-test lines for `=== 'lincoln'|'london'`,
  `name.toLowerCase() ===` and `isLincoln` finds only (a) the cosmetic `isLincoln` font/colour switch in
  new Stonebridge components, which is the permitted personality flag, and (b) the profile→child name
  match in `useActiveChild.ts:100`, which **moved** (it was `:51` at `65ee1ab`) rather than appeared.
  Build Studio access is a per-child settings document (`settings/buildStudio_{childId}`), never a name.
  **No new name-gating.**
- **MO→TX:** no new MO hardcoding (4.4).

---

## Step 1 — Architecture & tech debt (Band 1)

### 1.1 Files ≥ 1,500L — **22** (was 19)

`npm run census:arch-audit -- --base=65ee1ab` prints **22** production files ≥ 1,500L of **1,060** scanned.
Sizes now, with the base size from `git show 65ee1ab:<file> | wc -l` in brackets:

`useQuestSession.ts` **4,205** [2,275] · `PlannerChatPage.tsx` **4,049** [3,942] ·
`BuildStudioEditor.tsx` **3,576** [new] · `chat.ts` 3,131 [3,129] · `BookEditorPage.tsx` 2,505 [2,433] ·
`KnowledgeMinePage.tsx` **2,227** [788] · `evaluate.ts` 2,106 [2,106] · `dataReviewExport.logic.ts` 2,052
[1,966] · `MyAvatarPage.tsx` 1,983 [1,897] · `TodayPage.tsx` 1,958 [1,982] · `WorkshopPage.tsx` 1,928 ·
`shellyChat.ts` 1,919 · `CurriculumTab.tsx` 1,899 [1,888] · `EvaluateChatPage.tsx` **1,888** [1,241] ·
`TodayChecklist.tsx` 1,841 · `RecordsPage.tsx` 1,741 [1,614] · `LogWorkCard.tsx` 1,683 ·
`chatPlanner.logic.ts` 1,682 · `contextSlices.ts` 1,638 · `VoxelCharacter.tsx` 1,611 · `useBook.ts`
**1,585** [987] · `useShellyChatActions.ts` 1,506.

**Joined:** `BuildStudioEditor.tsx`, `KnowledgeMinePage.tsx`, `EvaluateChatPage.tsx`, `useBook.ts`.
**Left:** `DevAdminTab.tsx` (1,530 → 1,475). `StickerLibraryTab.tsx` (`ARCH-52`) is unchanged at 1,483.

### 1.2 `useQuestSession.ts` 2,275 → 4,205L (+1,930) — `ARCH-04` has become the repo's largest file (`ARCH-56`)

`ARCH-04`'s row was last re-verified at 2,215L on 2026-07-19. In this window the hook grew by **85%**,
from fourth-largest to first. Evidence: the hook itself is one function, `export function
useQuestSession()` at **line 593**, whose body runs to the end of the file with its `return {` at
line **4,130** — so roughly 3,500 lines are one closure (`grep -n`); **44** `useState/useRef/useEffect/
useCallback/useMemo` sites (`grep -cE`); **19** non-merge commits touch it in the window
(`git log --oneline --no-merges 65ee1ab..origin/main -- <file> | wc -l`). Every one of those commits is
save-integrity work — `UX-494` (save and retry the original quest), `UX-495` (the addition pilot),
`UX-496`/`497` (protect unfinished saves before leaving or replacing a dig). That work is correct and
was the right priority; the cost is that it was all added to the one hook, beside the quest-type
dispatch `ARCH-04` already called tangled. The *pure* halves did land as their own modules —
`questRun.ts` (+412), `questSourceWrites.ts` (+285, the one transactional `evaluationSessions` writer),
`questSaveCopy.ts` (+278), `mineAdditionProbe.ts` (+509) — which is the seam: the hook now holds
**two** separable state machines, *run lifecycle and save/retry* (bound to `questRun`/`questSourceWrites`)
and *per-quest-type question flow* (`ARCH-04`'s original domain split).
`KnowledgeMinePage.tsx` grew alongside it, 788 → 2,227L (+1,439, the exit/replace guard dialogs and
their copy), so the quest feature as a whole added more than 3,300 lines to two files.
**Severity P2, band 1** (raised from `ARCH-04`'s standing P3 because the file is now both the largest
and the most-churned in the window). **Proposed action:** design-first read, then extract
`useQuestRun` (lifecycle + save/retry, binding the already-pure `questRun.ts` / `questSourceWrites.ts`)
out of `useQuestSession` *before* any domain split — the save rail is what the window's tests pin, so it
is the half a decomposition can be asserted against. Not a `PROMPT_FIX` drive-by: this hook writes
`evaluationSessions`, `skillSnapshots` (via the central writer) and `learnerModels`.

### 1.3 `BuildStudioEditor.tsx` — new at 3,576L, one component (`ARCH-57`)

Landed whole across `FEAT-244`…`249` (25 non-merge commits in the window). One default-exported
component starting at **line 444** and running to the end of the file; **97** hook sites (`grep -cE` as
above) — more than `LogWorkCard.tsx`'s 77, which `ARCH-55` filed last cycle. The feature directory is
otherwise well-factored: `npm run census:arch-audit` shows `build-studio` at **32 source / 29 test**
files, and the editor's neighbours are single-purpose (`arcadeBridge.ts` +1,107, `buildStudioScope.ts`,
`buildStudioPendingStore.ts`, `buildStudioChallenges.ts`, `lanternCoveFidelity.ts`, …). So — like
`LogWorkCard` — the logic is mostly extracted and tested and what remains is the React binding of
several concerns (bridge capture, challenge attempt, save/recovery download, reflection, Ask card).
**Severity P3, band 1.** **Proposed action:** design-first read when the next Build Studio slice lands;
lift the save/recovery binding into a hook beside `buildStudioPendingStore.ts`. It writes
`buildStudioVersions` and (via jobs) `hours`, so the same "asserted by the existing suites" condition as
`ARCH-55` applies.

### 1.4 Drift — files that moved > 150L

`census:arch-audit -- --base=65ee1ab` → **89** files with |net delta| > 150L, **all** of them additions.
The overwhelming majority are new modules in the four lanes named in the header (Build Studio,
Stonebridge, Block Muncher Ask, quest saves). **Pre-existing** files that crossed the line:
`useQuestSession.ts` (+1,930, §1.2), `KnowledgeMinePage.tsx` (+1,439), `EvaluateChatPage.tsx` (+647),
`useBook.ts` (+598), `FoundationsTab.tsx` (+440), `BookReaderPage.tsx` (+411), `ShellyChatPage.tsx`
(+277), `BookshelfPage.tsx` (+211), `questTargeting.ts` (+208), `conceptOverride.ts` (+185),
`questModelSync.ts` (+179), `useShellyChatFlows.ts` (+179). Each traces to a named ledger row in the
window (`UX-490`…`497`, `UX-487`/`488`, `UX-473`), i.e. reviewed growth, not silent growth.
**`EvaluateChatPage.tsx` and `useBook.ts` both crossed 1,500L in one window** — filed together as
`ARCH-58` (P3, watch-and-read; the growth is the `UX-491`/`492` child-binding + source-of-record work and
the `UX-473`/`487` save/reader-session work respectively, both correct, both added to the one file).

`PlannerChatPage.tsx` (`ARCH-02`) grew **+107L** — below the drift threshold, but it is the first growth
after two flat cycles, the `usePlannerAskHandoff.ts` lane (**+1,274**, new) landing beside it rather than
in it. **`ARCH-02` is unaddressed for an eighth consecutive cycle.**

### 1.5 Bundle (`ARCH-05`/`ARCH-08`) — regressed again; a measured split now exists

Main chunk **4,741.00 kB** (Step 0), +352.60 kB, `lazy(` count **0**. The 10-04 finding still stands —
Three.js is reached from the app shell through `AvatarThumbnail`, so `ARCH-08` cannot be solved by a
route split. What is new this cycle is a **measured** number for the cheap half, which the last two
audits asked for and did not have:

> **Measurement (throwaway build, reverted, nothing committed):** replacing the two static imports
> `KnowledgeMinePage` and `BuildStudioPage` in `src/app/router.tsx` with `React.lazy(() => import(…))`
> and running `npx vite build` produced `index-*.js` **4,541.44 kB │ gzip 1,361.13 kB**, plus
> `KnowledgeMinePage-*.js` 129.44 kB and `BuildStudioPage-*.js` 71.36 kB. That is **−199.56 kB raw /
> −56.62 kB gzip (−4.2% / −4.0%) off the initial load for two `lazy()` lines.** Reproduce by making
> exactly that edit and building; the figure is a build reading, not a committed script.

Both routes are deliberate destinations behind their own gates (`RequireKnowledgeMineAccess`,
`RequireBuildStudioAccess`), so neither is on the first paint of `/today`. The Build Studio chunk is
smaller than its source suggests because Build Studio modules are also imported from outside the route —
`AppShell.tsx`, `TodayPage.tsx`, `SettingsPage.tsx` and three Records files
(`grep -rln "build-studio/" src`, non-test) — and those keep them in the main chunk. **Proposed action:** a `PROMPT_FIX` run lazy-loading the
two gated routes (plus `/stonebridge` and `/workshop`, unmeasured) behind a `Suspense` fallback — the
first route-level split this app would have. Still an owner decision per `ARCH-05`, but it no longer
needs a chunk graph to justify it.

### 1.6 Test coverage (`TEST-01`)

`census:arch-audit` → **5** feature directories with 0 test files, the same five (`auth`, `login`,
`not-found`, `planner`, `ui-preview`); `auth` and `planner` stay under `TEST-07`. `workshop` is still
**45 source / 8 test** files and `monthly-review` **15 / 7** — unchanged for a third cycle. Every new
lane shipped with tests (`build-studio` 32/29, `quest` 28/31). The 10-04 recommendations — a `workshop`
reducer/guard test and a `monthly-review` publish/photo-selection test — remain the two highest-value
additions.

### 1.7 `ARCH-06` / `ARCH-43` / `ARCH-07`

`census`: ActivityConfig refs **324 (81 files)** (was 309 / 78), WorkbookConfig refs **38 (12 files)** —
the legacy side is byte-identical to 10-25, so the new ActivityConfig refs are ordinary use, not
migration progress; completion is still not a drive-by. Name-literal sites **17 (15 files)**, unchanged;
`ARCH-43` stays OPEN. `grep -rn "TODO.*ARCH-07" src functions/src` → nothing.

---

## Step 2 — Functional / UX loop (Band 2)

### 2.1 "Where is Lincoln" (`FUNC-01`) — no new authority, one new record store

A grep for files that both name `learnerModels` and contain a Firestore write
(`grep -rlE "learnerModels" … | xargs grep -lE "tx\.set\(|setDoc\(|updateDoc\(|tx\.update\(|\.set\("`)
returns no file that did not exist at `65ee1ab`: **no new direct `learnerModels` writer in the window.**
`skillSnapshots` is still written only through `skillSnapshotWrites.ts`.

What the window did add is a **record-of-finding store** in front of the eval path:
`guidedEvaluationSources` (`UX-492`, `evaluate/guidedEvaluationSource.ts`, `firestore.ts:517`) — the
exact finalized finding, created once per ordered source in a transaction, which *Apply* must reference
before it writes. It is an execution record, not a "where is Lincoln" authority (nothing reads it to
decide what to teach), so it does not disturb the `DECISION_FUNC-01` ruling. It is, however, named in
neither `DECISION_FUNC-01_source_of_truth.md` nor `FUNC01_AUTHORITY_TRACE_2026-10.md` (`grep -c` → 0
in both). That is `DOC-29`'s class; recorded here rather than as a new row. Note also that `DOC-27`
(2026-10-05) re-labelled `DECISION_FUNC-01`'s table as a **historical** inventory and pointed at the
revision-bound trace, so `DOC-29`'s part (1) — *add the eighth writer to that table* — should now be
answered in the trace document instead; the row is left OPEN for its owner to re-scope.

### 2.2 Loop integrity — Build Studio save → hours → Records

Traced end to end, because it is the window's one new path from a child's work to the compliance record
and it is written **automatically** under the owner's narrow exception (`CLAUDE.md`, Operating Model):

1. **Capture/save.** `saveBuildStudioVersion` (`core/firebase/buildStudioVersionWrites.ts`) writes an
   immutable version and, for a NEW eligible save of a game in `CREDIT_PROJECT_IDS`
   (`buildStudioCreditProof.ts:81` — Apple Dash and Lantern Cove), one `buildStudioCreditJobs` document
   in the same transaction.
2. **State-label.** `useBuildStudioAutoCredit` works pending jobs while the child's Build Studio page or
   parent Records is open; `confirmBuildStudioCredit` re-proves the version and writes, in **one**
   transaction, an immutable receipt (`buildStudioCreditReceipts`), a per-child/day admission bucket
   (`buildStudioCreditDays`) and a normal `hours` row (`buildStudioHoursCreditWrites.ts:633–645`) with
   `childId`, `date` (the family's zone), `minutes`, `blockType: Project`, a `subjectBucket` and typed
   `buildStudioCredit` provenance.
3. **Count.** The row is an ordinary `hours` document, so it folds through the unchanged
   `collectHoursContributions` (4.1); it is registered in `TIME_AND_EVIDENCE_LEDGER_CENSUS_2026-09.md`
   line 227.

**The loop closes.** Two properties worth stating rather than assuming: (a) it is a **client workflow**
— a save made and never followed by an open Build Studio or Records view leaves its job pending
indefinitely, which is the design (`buildStudioHoursCreditWrites.ts` header) and not a silent drop,
since the job persists; (b) *evaluate* is deliberately not part of this path — a saved game writes no
learner state (`buildStudioVersionWrites.ts` boundary test), so Build Studio work reaches compliance but
not the learner model. That is a product choice, recorded here as such.

### 2.3 Shelly's path / no-shame

The window's parent-facing copy is about saves and recovery (*"Keep the original Retry available"*,
stopped-build states), not progress. Block Muncher Ask's weekly cap answers *"That is the most ideas for
this week. Try again later."* (`functions/src/shared/blockMuncherAskText.ts`) — a limit, not a judgement.
No shame language found (3.1). No finding.

### 2.4 Kid voice-first

Build Studio's editor and Ask card import the shared `VoiceInput` module (the build log shows
`BlockMuncherAskCard.tsx` importing it dynamically and `BuildStudioEditor.tsx` statically); the
challenge hints are spoken (`buildStudioHints.ts`, *"spoken hints that never edit source"*, `FEAT-244`).
Not re-walked on a device.

---

## Step 3 — Pedagogy & ethos (Band 3)

- **Pace/pressure language:** scanned the window's added non-test lines of `src/` and `functions/src/`
  (46,406 lines, `git diff 65ee1ab origin/main -- <non-test files> | grep '^+'`) for
  `behind|catch up|falling|deadline|on track|quota|target|streak|you should|overdue`. Every hit is
  non-pedagogical: `quota` is Block Muncher Ask's weekly admission cap, `deadline` a request timeout,
  `target` a git branch / an editor version / `selectQuestTargets`, and *behind* is prose about layout.
  **Clean.**
- **Diamonds-not-scores:** Build Studio shows the child no minute, total or credit (the writer's header,
  and `FEAT-246`'s parent-only Records card). No new scoring surface.
- **Charter reach:** `CHAT_TASKS` registry size **22** (`census:arch-audit`), unchanged; no new chat task.
  The one new AI-adjacent callable, `blockMuncherAsk`, calls no model — it files a GitHub issue.
- **Observation for the owner, not a finding:** Block Muncher Ask is the first path in the app by which
  a **child's** words leave the family's Firebase project for a public surface (a GitHub issue). The
  design confirms the exact public text before filing, keeps the original words private, applies an age
  filter, is off by default and enrolment-gated (`FEAT-249`). That is a reasonable shape; it is named
  here because the audit lenses would otherwise not see it.

**No new Band 3 findings.**

---

## Step 4 — Data integrity & compliance (Band 4)

### 4.1 `DATA-01` — holds

`grep -rn "computeHoursSummary(" src functions/src` (non-test) → **5** real call sites, the same five as
10-25 (`RecordsPage.tsx:595` — moved from :481 by that file's growth — `dataReviewExport.logic.ts:1549`,
`useWeekHours.ts:40`, `weekBySubject.ts:418`, `weekRibbon.logic.ts:320`) plus the comment at
`MonthlyTrend.tsx:27`. `git diff --stat 65ee1ab origin/main -- functions/src/shared/hoursContributions.ts
src/features/records/records.logic.ts` is **empty**: neither the counting rule nor the fold moved.
The core-hours figure is not recomputed — it is a fold over live Firestore data this environment cannot
read; the last recorded figure (598.73 h core, `ARCHITECTURE_AUDIT_2026-05.md`) is unchanged here and the
owner's live reading is the authority.

### 4.2 `DATA-02` — still NEEDS-DATA

`2026-12-06 − 2026-07-01 = 158` days past the freeze window. Requires a live Firestore export and the owner.

### 4.3 `DATA-13` — unchanged

`grep -n "Missouri" src/features/records/records.logic.ts` → lines **1046 / 1073 / 1120 / 1150**,
byte-identical to 10-25.

### 4.4 MO→TX lens

`grep -rlE "Missouri|'MO'|MO_" src functions/src` (non-test) → the same six files as 10-25
(`RecordsPage.tsx`, `ComplianceDashboard.tsx`, `records.logic.ts`, `family.ts`, `stateCompliance.ts`,
`complianceMapping.ts`). The new Build Studio hours writer is state-agnostic (a subject bucket and
minutes). Nothing in the window deepens the MO assumption.

### 4.5 Additive-hours invariant — two new `hours` writers, both correctly shaped

1. **`core/firebase/buildStudioHoursCreditWrites.ts`** (§2.2) — new; writes one `hours` row per eligible
   version inside a transaction with a receipt, never folds anything itself, registered in the time
   ledger census (line 227). Its correction path can only **lower or delete** that one row
   (`correctBuildStudioCreditHours`, `:667–709`: `minutes >= expectedMinutes` → `not-lower`), never
   re-earn — a deletion of an `hours` row, but a parent-initiated, owner-approved one on the parent's
   Records card, and the receipt/bucket that prevent re-crediting are never touched.
2. **The reader session** (`books/readerSession.ts`, `UX-487`/`488`) — the existing reader-hours write,
   re-bound to the committed reader and to the local day the read ends. Attribution and date only.

Both fold through the unchanged `collectHoursContributions`. **Invariant holds.**

### 4.6 `firestore.rules` and new collections

`firestore.rules` is untouched in the window (`git diff --stat 65ee1ab origin/main -- firestore.rules` →
empty). The six new collections are covered by the existing rules without edits: three family-scoped
Build Studio collections under the `families/{familyId}/{document=**}` owner rule, and three top-level
`blockMuncherAsk*` collections that are Admin-only by the rules file's global deny, which
`functions/src/blockMuncherAsk/records.ts`'s header says is asserted by a test. No action — but see
`DOC-31` for where `CLAUDE.md` does not yet describe them.

---

## Step 5 — Ledger and recommended actions

**Filed:**
- `ARCH-56` (§1.2) — `useQuestSession.ts` 4,205L, the repo's largest file; extract the run/save lane first.
- `ARCH-57` (§1.3) — `BuildStudioEditor.tsx` 3,576L, one component, 97 hook sites.
- `ARCH-58` (§1.4) — `EvaluateChatPage.tsx` and `useBook.ts` crossed 1,500L in one window.
- `DOC-31` (§4.6, §2.1) — `CLAUDE.md` drift from the Build Studio / Block Muncher window, listed below.

**`DOC-31` in full (proposal; `CLAUDE.md` is not edited by this run):** (1) *"Cloud Functions (29
exported)"* — `functions/src/index.ts` now also exports `blockMuncherAsk` (line 25), which the list
does not name; (2) `fileFeatureRequests` is described as *"the only code path in the repo that talks to
the GitHub API"* — `functions/src/blockMuncherAsk/` now does too (`config.ts:24` `API_ORIGIN =
"https://api.github.com"`, through a GitHub App rather than the PAT); (3) the **Global collections**
table lists only `chapterBooks`, omitting `blockMuncherAskGrants` / `Owners` / `Requests`; (4) the
family **Firestore Collections** table has a `buildStudioVersions` row but none for
`buildStudioCreditReceipts`, `buildStudioCreditDays` or `buildStudioCreditJobs` (the last is named in
the Operating Model prose only); (5) the **Cloud Functions Structure** list has no
`functions/src/blockMuncherAsk/` entry. The `[collection-count]` generated span is already correct
(**PASS**, 56), so only the prose tables lag. Not applied here because the CF count has no committed
deriving script and the table rows are description, not stat numbers.

**Status updates (status cell only, no row body rewritten):** four rows still read *"LOCAL CANDIDATE …
not pushed, no PR"* for work that is on `main`. Each is flipped to the house form, evidence from
`gh api repos/barnes-ngb/first-principles-engine/pulls/<n>` (`merged_at`) and the PR body's own row id:
- `FEAT-246` → **MERGED** (PR #1984, 2026-11-20) — PR body names `FEAT-246`.
- `FEAT-247` → **MERGED** (PR #1989, 2026-11-21) — *"Add Lantern Cove to Build Studio with challenges
  and automatic credit"*, branch `feat/build-studio-lantern-cove`, the branch both rows name.
- `FEAT-248` → **MERGED** (PR #1989, 2026-11-21) — same PR; `CLAUDE.md`'s Operating Model already
  describes the Lantern Cove credit as shipped.
- `UX-502` → **MERGED** (PR #1998, 2026-11-30) — PR body names `UX-502`.

The bodies of `FEAT-247`/`248` still say *"uncommitted edits … not pushed"*; a correct ledger PR does
not rewrite a row body, so that sentence stands as history under a status cell that is now true.

**Re-verifications (no row rewritten):** `ARCH-02` OPEN, eighth cycle, **+107L**; `ARCH-04` superseded in
practice by `ARCH-56` (row left as-is; the fix that closes `ARCH-56` should close both);
`ARCH-05`/`ARCH-08` OPEN — main chunk **+352.60 kB**, 0 `lazy(`, a two-line split measured at
**−199.56 kB**; `ARCH-44` OPEN (`dataReviewExport.logic.ts` 1,966 → 2,052); `ARCH-43` OPEN (17 sites);
`ARCH-55` OPEN (`LogWorkCard.tsx` unchanged at 1,683); `DATA-01` holds; `DATA-02` NEEDS-DATA;
`DATA-13` OPEN; `DOC-29` OPEN (see 2.1 for its re-scope note); `TEST-01` OPEN (workshop 45/8,
monthly-review 15/7).

**Mechanical fixes applied:** the ledger header's `Last audit` bump, the four status cells above, and
the `DOCUMENT_INDEX.md` entry for this report (with 10-25 moved to HISTORICAL, as each prior cycle did).

**Recommended `PROMPT_FIX` order:**
1. `ARCH-05` — lazy-load the gated `/quest` and `/build-studio` routes (§1.5). Measured, two lines,
   the first route-level split this app would have, and the bundle has grown +510 kB across the last
   two windows.
2. `DOC-31` — five `CLAUDE.md` corrections; every agent run reads that file first, and two of the five
   are claims that are now false.
3. `DATA-13` — route the four Missouri literals through `stateCompliance.ts` (unchanged, still the
   cheapest unblocker for TX).

`ARCH-56`, `ARCH-57` and `ARCH-58` are design-first reads, not fix targets yet; `ARCH-56` is the one to
schedule first because the Mine is where Lincoln's re-evaluation cadence lives.

*Every number above is printed by `npm run census:arch-audit -- --base=65ee1ab`, `npm run build` (and the
reverted throwaway build named in §1.5), the named `grep`/`wc -l`/`git` commands, or the test runners'
own summaries; the window's size is `git diff --shortstat`. The "232 commits" figure is `git log
--oneline | wc -l` and is flagged above as an over-count. PR merge dates come from the GitHub API.*
