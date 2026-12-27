# Architecture Audit — 2026-12-27

> **Type:** Monthly deep audit (scheduled run).
> **Auditor:** Claude Code · **Date:** 2026-12-27
> **Branch:** `claude/brave-feynman-n5hc40` · **Prompt:** `docs/review/prompts/PROMPT_ARCH_AUDIT.md`
> **Rule:** inspect / validate / propose only. No structural fix is applied; mechanical doc corrections only.
> **Prior audit on `main`:** `ARCHITECTURE_AUDIT_2026-10-25.md` (window end `65ee1ab`).
> **Window:** `65ee1ab` → `ca2e488` (`origin/main` when this run started): **369 files, +109,224 / −2,492**
> (`git diff --shortstat 65ee1ab ca2e488`).
>
> **Seven earlier audit PRs of this same window are still open** (#1928, #1942, #1971, #1992, #1993, #1999,
> #2002; read from the GitHub API on 2026-12-27, hand-listed). None of their findings are in the ledger, and
> their IDs collide. **This report replaces all seven.** It carries forward their still-true findings under
> IDs none of them used, re-checked on the current tree, so the owner can merge this one and close the rest
> (`DOC-35`). The wider window's survey was done by #2002 at `8a658dd`; this run re-ran the counts and read
> the four PRs that landed since (#2003–#2006) in full.
>
> **Headline:** baseline green. The bundle split that three audits asked to have measured is now measured, and
> **the earlier advice about where to start was wrong**: making only Build Studio lazy saves 71 kB, while
> making every page except Today lazy cuts the main chunk by 48% (§1.4). One product gap got wider this week:
> saved "what to work on next" advice is now withheld from the planner and Ask AI for most of an ordinary week
> (`FUNC-19`, §2.2).

---

## Step 0 — Baseline

Fresh `npm ci` of `ca2e488`, run in this environment:

```
npm run lint                      → 0 errors, 2 warnings
npx tsc -b                        → CLEAN
npx vitest run (3 shards)         → 913 files, 14,522 passed + 1 skipped, 0 failing
cd functions: npm run lint        → CLEAN
cd functions: npx tsc --noEmit    → CLEAN
cd functions: npm test            → 83 files, 1,963 passed, 0 failing
npx vite build                    → main chunk 4,746.59 kB │ gzip 1,419.82 kB
node scripts/check-docs-alignment.mjs → HARD passed, 11 SOFT; [ledger-status] PASS
```

**Baseline: GREEN.** The root totals are the three shard summaries added (305 + 305 + 303 files;
5,412 + 4,667 + 4,443 passed). Since 10-25: root 790 → 913 files, functions 79 → 83. `npm run test:rules` was
not run here; `firestore.rules` did not change in the window (§4.6).

The two lint warnings are the known `StickerLibraryTab.tsx:374` dependency warning and an unused
`eslint-disable` at `usePlannerAskHandoff.ts:731`. Each is a one-line fix for the next run in that file.

## Step 0.5 — Lenses

- **Learning-loop integrity:** see §2.2, the main functional finding.
- **Multi-kid generality:** 17 name-literal sites in 15 files (`census:arch-audit`), unchanged from 10-25. The
  window adds no `=== 'lincoln'` / `=== 'london'` comparison in non-test code. `ARCH-43` stays open.
- **MO→TX:** no new Missouri assumption (§4.3).

---

## Step 1 — Architecture & tech debt (Band 1)

### 1.1 Files ≥ 1,500L — 22 (was 19)

From `npm run census:arch-audit -- --base=65ee1ab` (1,063 files scanned). The four that joined and the ones
that moved most:

| File | Now | 10-25 |
|---|---:|---:|
| `quest/useQuestSession.ts` | **4,205** | 2,275 |
| `planner-chat/PlannerChatPage.tsx` | 4,051 | 3,942 |
| `build-studio/BuildStudioEditor.tsx` | **3,576** | new |
| `quest/KnowledgeMinePage.tsx` | **2,227** | 788 |
| `evaluate/EvaluateChatPage.tsx` | **1,888** | 1,241 |
| `books/useBook.ts` | **1,585** | 987 |

`DevAdminTab.tsx` dropped under the line. `ARCH-02` (`PlannerChatPage`) is still open with its recommended
live-day-edit extraction unbuilt. The other standing judgments carry forward; the census measures size, not
cohesion, and those files were not re-read.

**Growth:** 89 files moved more than 150 lines since `65ee1ab`, and none since `8a658dd`.

### 1.2 `useQuestSession.ts` and `KnowledgeMinePage.tsx` (`ARCH-59`) — P2

`useQuestSession` is now the largest production file in the repo and is **one function**, from line 593 to the
end, with 44 hook sites. `startQuest` starts at :1247 and `endSession` at :2293, and each runs for roughly
600 lines. The growth is careful save-and-retry work (`UX-494`…`UX-497`) whose pure parts already live in
`questRun.ts`, `questSourceWrites.ts` and `questSaveCopy.ts`. The hook still carries every Mine write: hours,
XP, skill snapshots, learner model, days and sessions.

**Proposed:**
1. Move the five display components at the bottom of `KnowledgeMinePage.tsx` (`MineTripExit`,
   `MineTripSuggestion`, `QuestCard`, `RecoveryNotice`, `ResumeCard`) to their own files. No behaviour change.
2. After a design read, split the hook into save/recovery, the fluency session, and the question loop. The
   existing `childSwitch`, `saveRecovery` and `minePilot` tests must pin it.

### 1.3 Two more large single functions (`ARCH-60`, `ARCH-61`) — P3

- **`BuildStudioEditor.tsx`** (`ARCH-60`): one component from line 444, 97 hook sites. Four separable groups:
  the bridge/attempt, save and recovery, challenges, and the spoken note. Saving creates the version and its
  automatic hours-credit job in one transaction, so any split must keep that order.
- **`EvaluateChatPage.tsx`, `useBook.ts` and `usePlannerAskHandoff.ts`** (`ARCH-61`): `EvaluateDraft`
  (from :539) is the tangled part of the first. `useBook.ts` holds four hooks, and moving `useBookshelf`,
  `useDraftBook` and `useCompletedBook` to their own file is mechanical. `usePlannerAskHandoff.ts` is a single
  1,274-line hook. This row joins findings that only #1928, #1942 and #2002 held.

### 1.4 Bundle (`ARCH-05` / `ARCH-08`) — measured at last

The main chunk is **4,746.59 kB**, up 358.19 kB from 10-25 (4,388.40). `router.tsx` still has no `lazy(`.

Three audits asked for a measurement before anyone ranked a split. This run made it. In throwaway copies of
this commit, the named page imports in `router.tsx` became `lazy(() => import(…))`, the shell's `<Outlet />`
was wrapped in `<Suspense>`, and `npx vite build` was run on each. Nothing from this experiment is committed.

| What is lazy | Main chunk | gzip | Change |
|---|---:|---:|---:|
| nothing (today) | 4,746.59 kB | 1,419.82 kB | — |
| `BuildStudioPage` | 4,676.04 kB | 1,399.30 kB | −70.55 kB (−1%) |
| `BuildStudioPage` + `StonebridgePage` | 4,665.51 kB | 1,395.38 kB | −81.08 kB (−2%) |
| all 29 pages except `TodayPage` | **2,473.42 kB** | **749.27 kB** | **−2,273.17 kB (−48%)** |

**What this changes:**
- **Do not start with Build Studio.** #2002 called it the cheapest split. It is cheap, but it returns almost
  nothing, because Records, Settings, Today and the credit writer import parts of the same feature.
  `StonebridgePage` is similar: the Hero Hub shares its village.
- **The gain comes from doing all the pages together.** It needs only `router.tsx` and no answer on Three.js.
- **Three.js (`ARCH-08`) is in what remains.** `AppShell` imports `AvatarThumbnail`, which imports `three`. This
  run did not measure how much of the 2,473 kB that is.

**Not proven here:** this measured build output only. The experiment was not run in a browser, tested or timed
on a phone. A real change also needs a failure screen: an open tab can ask for a page file that a newer deploy
has replaced, which is the case `FIX-253` already handles for PDFs. **Proposed:** one owner-assigned run that
makes every page except Today lazy and adds that failure screen and a loading state. It is the best return in
Band 1.

### 1.5 Tests and migrations

- **`TEST-01`:** five feature folders still have no tests (`auth`, `login`, `not-found`, `planner`,
  `ui-preview`); `TEST-07` covers the two with real logic. `workshop` is still 45 source / 8 test files and
  `monthly-review` 15 / 7. The best two additions remain a workshop reducer/guard test and a monthly-review
  publish/photo-selection test. Test-only PRs #1970, #1991, #2000 and
  #2001 are also open (2026-12-27) and may already cover some of this; this run did not review them.
- **`ARCH-06`:** 324 ActivityConfig references (81 files) against 38 WorkbookConfig references (12 files).
  The legacy side has not moved. Finishing it is still its own run.
- **`ARCH-07`:** no removable ladder TODO remains.

---

## Step 2 — Functional / UX loop (Band 2)

### 2.1 "Where is Lincoln" (`FUNC-01`) — no new competing answer

The window changed existing `learnerModels` writers and added none. `DOC-29`'s first half is still true:
neither `DECISION_FUNC-01_source_of_truth.md` nor `FUNC01_AUTHORITY_TRACE_2026-10.md` names
`programCompletionWrites.ts`. Its second half (21 tasks → 22) was fixed in `CLAUDE.md` by `DOC-28`.

### 2.2 Saved next-step advice is missing for most of an ordinary week (`FUNC-19`) — P2

The weekly synthesis saves up to three next moves on the learner model. New evidence stamps
`synthesisStaleAt`, which marks that advice as out of date. Traced on this tree:

1. **What marks it:** a quest that changes a level (`questModelSync.ts:245`), a guided evaluation
   (`evalModelWriteback.ts:81`), a review confirm (`writeReviewAction.ts:59`), a workbook position update
   (`workbookPositionSync.ts:143`) and a Today struggle signal (`stuckRetestQueue.ts:136`). Since `UX-505`, a
   quest that simply answers a queued check marks it too.
2. **What goes quiet:** the Stonebridge invitation into the Mine (`mineInvitation.ts:215`), unless a queued
   check supplies one. Since `UX-503`, the AI context as well: `learnerModelSlice.ts:133` drops the moves from
   the planner and Ask AI prompts. (The weekly review reads the same slice, but refreshes the advice first.)
3. **What refreshes it:** the Sunday 00:15 run, a retried weekly review, and since `UX-503` a parent tapping
   *Refresh suggestion* in the planner or Foundations.

Each step is honest, and withholding stale advice is right. Together they mean the first scan or evaluation of
the week removes the advice from the planner and from the child's door into the Mine until Sunday, unless a
parent notices the button. A child cannot refresh it. This reproduces a weak link that `PROCESS_OVERVIEW.md`
already names: Lincoln visits the Mine only about weekly. Nothing is recorded wrongly.

`FUNC-17` in #1971 found the invitation half. `UX-503` has since partly eased it with the button and widened it
to the planner and Ask AI, so it is re-filed here as `FUNC-19`.

**Options for the owner:**
1. Accept it. The button is enough.
2. Keep a saved move while **that move's own concept** has no newer evidence. No extra AI cost.
   **Recommended:** it keeps the honesty rule and should remove most of the silence.
3. Refresh automatically, at most once a day. One paid AI call per active day per child.

### 2.3 Stonebridge reads almost nothing aloud (`FUNC-20`) — P3

The only spoken control in the village is *Hear the thank you* (`StonebridgeLocationDialog.tsx:369`). The Mine
invitation, its buttons and the place descriptions are text only (`StonebridgeMineInvitation.tsx` has no speech
code), on a page used by a child who reads at about first-grade level. **Proposed:** one *Hear it* control on
the invitation and the place dialog, never automatic. Re-filed from #1971's `FUNC-18`.

### 2.4 Shelly's path

The new refresh button reports waiting, changed-evidence and failure separately, blocks a second paid call
while one is running, and is shown only to parents. The mid-week planner line now says *Previous focus* rather
than presenting old advice as current. No shame language found.

---

## Step 3 — Pedagogy & ethos (Band 3)

- **Pace and pressure:** the lines added since `8a658dd` contain no pace or pressure wording. #2002 scanned the
  rest of the window and found none.
- **Diamonds, not scores:** the new Apple Dash parent questions (`UX-504`) ask about the child's own guess and
  no longer assume a score.
- **Charter reach:** the task registry has 22 entries (`census:arch-audit`), unchanged. The known
  `analyzePatterns` gap stays under `DOC-04`.

**No new Band 3 finding.**

---

## Step 4 — Data integrity & compliance (Band 4)

### 4.1 `DATA-01` holds

The shared counting rule (`hoursContributions.ts`) and the Records fold (`records.logic.ts`) have **no diff**
across the window. The same five callers read `computeHoursSummary`. The core-hours figure is not restated: it
comes from live records this environment cannot read.

### 4.2 Additive-hours rule — holds, with one owner-approved change of input

One new `hours` writer joined the window (`buildStudioHoursCreditWrites.ts`, the approved automatic credit), and
none since `8a658dd`.

**`UX-506` changed how many minutes a new My Books reading session records.** It stops counting time when the
page is hidden and nothing is playing. The ledger records Nathan's approval, and the shared count is untouched.
Read in full, it is sound:
- Overlapping page time, recordings and read-aloud count once (`useReadingClock.ts`).
- The book total uses an atomic increment, and the old whole-book total write is switched off for the reader,
  so two devices cannot overwrite each other's minutes.
- Story Call still counts the whole call. The local date and one-minute floor are unchanged.

**One doc gap:** the reading row in `TIME_AND_EVIDENCE_LEDGER_CENSUS_2026-09.md` (line 233) says only "measured
minutes". It should say hidden silent time is excluded, because that is the rule someone would check when a
number looks low. Included in `DOC-34`.

### 4.3 `DATA-13`, `DATA-02`

- **`DATA-13`** is unchanged: four "Missouri" strings in `records.logic.ts` (:1046, :1073, :1120, :1150).
  Small, and it unblocks Texas.
- **`DATA-02`** still needs a live export and the owner.

### 4.4 Registries

`census:child-switch` reports 106 rows, no open severity and no problems. `census:time-ledger` reports 62 rows
and no problems.

### 4.5 Documentation drift (`DOC-34`) — P3

`CLAUDE.md` and related docs do not describe the window:
1. `blockMuncherAsk` (`functions/src/index.ts:25`) is not in the Cloud Functions list, whose heading still says
   29. The `fileFeatureRequests` entry still claims to be the only code that calls GitHub. **This one matters
   for privacy:** the function can post a child's confirmed words to a public issue.
2. `buildStudioCreditJobs`, `buildStudioCreditReceipts` and `buildStudioCreditDays` have no collection rows,
   and neither do the global `blockMuncherAskGrants`, `blockMuncherAskOwners` and `blockMuncherAskRequests`.
3. `generateLearnerSynthesisNow` is described there and in `SYSTEM_PROMPTS.md` as regenerating when the model is
   read. It never has. Since `UX-503` a parent's button calls it. The Foundations tab is also no longer
   "read-only except for one write".
4. Tech-debt sizes are stale (`useQuestSession` 2,275 is now 4,205; `ShellyChatPage` 647 "Stable" is now 1,151).
5. Ledger rows `FEAT-246`, `FEAT-247` and `FEAT-248` still say *not pushed, no PR*. PRs #1984 and #1989
   merged on 2026-11-20 and 2026-11-21 (GitHub API).
6. The ledger's §6 table is broken in two by a footnote (line 808 at `ca2e488`), and `UX-486` sits after §8.
7. The time census needs the `UX-506` rule (§4.2).

These change the operating manual or other runs' rows, so they are proposed rather than applied.

### 4.6 Rules

`firestore.rules`, `storage.rules` and `firestore.indexes.json` have no diff in the window.

---

## Step 5 — The audit pile-up, and what to do next

### 5.1 `DOC-35` — the audit itself is not landing

The routine runs about weekly although the prompt says monthly. Each run opens a PR against the same unmerged
window, so each one repeats the last and reuses its IDs. `ARCH-56` alone has several meanings across the seven.
`PROCESS_OVERVIEW.md`'s own collision rule says to merge one audit before starting the next.

**Proposed (owner's choice):**
1. Merge this PR and close #1928, #1942, #1971, #1992, #1993, #1999 and #2002. Their findings are carried here.
   This run did not touch those PRs.
2. Set the routine to monthly, or have it stop when an audit PR is already open. This run did not change the
   schedule or the prompt.

### 5.2 Ledger

**Filed:** `ARCH-59`, `ARCH-60`, `ARCH-61`, `FUNC-19`, `FUNC-20`, `DOC-34`, `DOC-35`. `ARCH-56`–`58`,
`FUNC-17`–`18` and `DOC-30`–`33` are skipped because the open PRs or earlier reports use them.

**Mechanical fixes applied:** `pageCheck` added to the task list in `SYSTEM_PROMPTS.md`; its count corrected
from 21 to 22 in `DOCUMENT_INDEX.md`; this report indexed and the 10-25 entry marked historical; the ledger's
*Last audit* line.

### 5.3 Recommended order

1. **`ARCH-05`** — make every page except Today lazy. Measured at −48% of the main chunk.
2. **`FUNC-19`** — needs the owner's choice first; option 2 recommended.
3. **`DATA-13`** — small, and Texas needs it.

*Counts come from `census:arch-audit`, `census:child-switch`, `census:time-ledger`, the test and build
summaries, or the named `git`/`grep`/`wc -l` command. PR numbers and dates come from the GitHub API, read
2026-12-27. Approximate spans are marked as such.*
