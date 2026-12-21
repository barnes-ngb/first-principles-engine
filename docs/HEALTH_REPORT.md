# Code Health Report — 2026-12-21

## Reproducible snapshot

Automated health audit (scheduled routine). Revision **8a658ddf0f8ca1d63884ba1c5f8660bed1bab960** (`origin/main`, PR #1998 merge); as-of **2026-12-21** at UTC midnight. Previous report: 2026-09-28 at `12ad312b1586437979a6a46cf9d91eb0288aa74b`.

Run from the repository using Node 22 (full Git history required):

```text
node scripts/health-census.mjs --rev=8a658ddf0f8ca1d63884ba1c5f8660bed1bab960 --as-of=2026-12-21
```

Tracked .ts/.tsx under src and functions/src; Git blob LF lines; .test/.spec test filenames. CURRENT Markdown rows deduplicated by path; age from last reachable commit timestamp, UTC midnight; age is not proof of staleness.

| Metric | Value | 2026-09-28 |
| --- | ---: | ---: |
| TypeScript lines (src and functions/src) | 532314 | 382731 |
| Commits reachable from pinned revision | 4288 | 3783 |
| Test source files in those roots | 914 | 724 |
| Unique CURRENT Markdown documents | 82 | 74 |
| CURRENT documents last touched more than 30 days earlier | 77 | 42 |

Other counts, each from the command named:

| Metric | Value | Source |
| --- | ---: | --- |
| Collection helpers (`firestore.ts`) | 56 | `node scripts/check-docs-alignment.mjs` → `[collection-count] all spans == 56` |
| Cloud Functions exported | 30 | the export list in `functions/src/index.ts` (named below, not counted by hand) |
| Chat task registry keys | 22 | `CHAT_TASKS` in `functions/src/ai/tasks/index.ts` (`generate` aliases `handleChat`) |
| `path:` entries in `src/app/router.tsx` | 41 | `grep -c 'path:' src/app/router.tsx` |
| Main JS chunk | 4,741.00 kB (1,417.75 kB gzip) | `npm run build` output, `dist/assets/index-*.js` |

The 30 exports: `healthCheck`, `chat`, `analyzeEvaluationPatterns`, `weeklyReview`, `generateWeeklyReviewNow`, `generateLearnerSynthesisNow`, the five monthly-review functions, `generateActivity`, the twelve image functions, `transcribeAudio`, `fileFeatureRequests`, `generateCompliancePack`, `sweepCompliancePacks`, `submitCatalogOrder`, **`blockMuncherAsk`** (new since the last report).

## Build Status (this run, revision above plus this branch's doc-only edits)

| Check | Status | Notes |
|-------|--------|-------|
| **Build** | ✅ PASS | `tsc -b && vite build` clean (13.8 s). Fresh sandbox — `npm ci` at root and in `functions/` required. |
| **Lint** | ⚠️ 2 WARNINGS | 0 errors. `StickerLibraryTab.tsx:374` `react-hooks/exhaustive-deps` (the `stickers` conditional); `usePlannerAskHandoff.ts:731` unused `eslint-disable` directive for `react-hooks/set-state-in-effect`. The three `sessionTimer` warnings reported in every cycle through September are gone. `--fix` not applied — see below. |
| **Tests (root)** | ✅ PASS | `npx vitest run` on the final pushed tree: **913 files, 14,467 passing, 0 failing, 1 skipped**. An earlier run had 1 failure caused by this audit's own CLAUDE.md edit, which has been reverted (see *Auto-fix reverted*). |
| **`docs:check`** | ✅ HARD PASS | All HARD checks pass; 12 SOFT warnings (listed under *Needs human attention*). |
| **npm audit (prod, root)** | 🔴 11 (3 moderate, 7 high, 1 critical) | Up from 1 moderate in September. Packages: `websocket-driver` (critical), `@grpc/grpc-js`, `dompurify`, `react-router`, `zod` (high), `fflate`, `protobufjs` (moderate). `npm audit fix` (non-breaking) is reported available. |
| **npm audit (prod, functions)** | 🔴 high + critical present | Includes `cross-spawn` (critical), `@fastify/busboy`, `@grpc/grpc-js`, `body-parser`, `brace-expansion` (high), `fast-xml-parser`, `glob` (moderate); `npm audit fix` reported available. |
| **npm audit (full)** | ⚠️ root 43 (1 low, 23 moderate, 14 high, 5 critical); functions 49 (36 moderate, 7 high, 6 critical) | Remainder needs `--force` (breaking). |

## Doc Accuracy

| Claim | Doc value | Computed | Status |
|-------|-----------|----------|--------|
| MASTER_OUTLINE scale block | September snapshot | 2026-12-21 census above | **Auto-fixed** |
| CLAUDE.md `Cloud Functions (N exported)` | 29 | 30 | **Auto-fixed** (`blockMuncherAsk` added) |
| MASTER_OUTLINE "chat-dispatched task types (N total)" | 21 | 22 | **Auto-fixed** (`pageCheck` added) |
| Collection-count spans | 56 | 56 | OK (generated) |
| Navigation (MASTER_OUTLINE) | missing Stonebridge + Build Studio | `AppShell.tsx` | **Auto-fixed** |

- **Missing file references** (`MASTER_OUTLINE.md`, `DOCUMENT_INDEX.md`, `CLAUDE.md`): eight names resolve to no tracked file — `AGENTS.md`, `CreativeTimeLog.tsx`, `PARENT_EXPERIENCE_ALIGNMENT_PLAN.md`, `PARENT_EXPERIENCE_AUDIT.md`, `QuickCaptureSection.tsx`, `QuickCaptureSection.test.tsx`, `components/ChildSelector.tsx`, `scanAdvance.ts`. All are deliberate history (REMOVED index rows, dated changelog entries, or prose recording a deletion). No action. The September `captureRowWrite.ts` finding no longer reproduces.
- **Unindexed docs:** none (`[index-fs] all 148 docs indexed`).
- **Charter alignment:** every chat task handler reaches `buildContextForTask` / `CHARTER_PREAMBLE`; `pageCheck` reuses the `scan` slices.

### Oldest indexed CURRENT documents

Age measures the last reachable commit, not accuracy. STALE-CHECK: a human should verify each before relabelling.

| Document | Age in whole days |
| --- | ---: |
| `ENGINE_V2.md` | 292 |
| `KNOWLEDGE_MINE_BRIEF.md` | 273 |
| `WEEKLY_CONUNDRUM_ARC.md` | 267 |
| `HERO_HUB_ANIMATION_TUNING.md` | 257 |
| `STONEBRIDGE_BIBLE.md` | 257 |
| `WORKBOOK_ACTIVITYCONFIG_BACKFILL.md` | 257 |
| `first-principles-system-review.md` | 257 |
| `SCRIPT_CONVENTIONS.md` | 253 |
| `investigations/backend-reliability-assessment.md` | 252 |
| `DESIGN_SKIP_SYSTEM_V2_2026-04-09.md` | 243 |
| `EVALUATION_METHODOLOGY_2026-04.md` | 218 |
| `EVALUATION_SYSTEM_FULL_SWEEP_2026-05.md` | 217 |
| `PROFILE_LIMITS_AUDIT.md` | 209 |
| `DESIGN_MONTHLY_REVIEW_BOOK.md` | 208 |
| `design-pass-v1/copy-pass-audit.md` | 208 |

## Largest Files

Files over 500 lines (including tests): 245 (`git ls-files 'src/*.ts' 'src/*.tsx' 'functions/src/*.ts' | xargs wc -l | awk '$1>500'`).

### Production files over 1,500 lines

| File | Lines | 2026-09-28 |
| --- | ---: | ---: |
| `src/features/quest/useQuestSession.ts` | 4205 | 2275 |
| `src/features/planner-chat/PlannerChatPage.tsx` | 4049 | 3942 |
| `src/features/build-studio/BuildStudioEditor.tsx` | 3576 | new |
| `functions/src/ai/chat.ts` | 3131 | 3108 |
| `src/features/books/BookEditorPage.tsx` | 2505 | 2433 |
| `src/features/quest/KnowledgeMinePage.tsx` | 2227 | below the Sept top-15 cut (1841) |
| `functions/src/ai/evaluate.ts` | 2106 | 2106 |
| `src/features/records/dataReviewExport.logic.ts` | 2052 | below the Sept top-15 cut |
| `src/features/avatar/MyAvatarPage.tsx` | 1983 | 1897 |
| `src/features/today/TodayPage.tsx` | 1958 | 1952 |
| `src/features/workshop/WorkshopPage.tsx` | 1928 | 1928 |
| `functions/src/ai/tasks/shellyChat.ts` | 1919 | 1919 |
| `src/features/progress/CurriculumTab.tsx` | 1899 | 1857 |
| `src/features/evaluate/EvaluateChatPage.tsx` | 1888 | — |
| `src/features/today/TodayChecklist.tsx` | 1841 | 1841 |
| `src/features/records/RecordsPage.tsx` | 1741 | — |
| `src/features/today/LogWorkCard.tsx` | 1683 | — |
| `src/features/planner-chat/chatPlanner.logic.ts` | 1682 | — |
| `functions/src/ai/contextSlices.ts` | 1638 | — |
| `src/features/avatar/VoxelCharacter.tsx` | 1611 | — |
| `src/features/books/useBook.ts` | 1585 | — |
| `src/features/shelly-chat/useShellyChatActions.ts` | 1506 | — |

"—" = not in the September report's table (it listed only the top 15 including tests).

## Decomposition Candidates

- **`useQuestSession.ts` — +1,930 lines since September (2275 → 4205)**, now the largest file in the repo. CLAUDE.md's Known Technical Debt still says 2,275L.
- **Crossed 2,000 lines for the first time:** `BuildStudioEditor.tsx` (3576, new feature), `KnowledgeMinePage.tsx` (2227), `dataReviewExport.logic.ts` (2052).
- Grew >200 lines: `useQuestSession.ts` only. `PlannerChatPage.tsx` +107 since September.

## Issues Found

### Auto-Fixed
- `docs/MASTER_OUTLINE.md` — scale block re-pinned to this revision and date (census output pasted verbatim).
- `docs/MASTER_OUTLINE.md` — Parent nav gains **Stonebridge** (after Books) and **Build Studio** (after Game Workshop, opt-in gated); Kid nav gains **Build Studio** (after Today) and **Stonebridge** (after My Hero), matching `AppShell.tsx` order.
- `docs/MASTER_OUTLINE.md` — chat task count 21 → 22, `pageCheck` added to the list.
- `docs/SYSTEM_PROMPTS.md` — `pageCheck` added to the dispatch diagram, the model table, the task → slice table and §4 (a one-paragraph write-up from `tasks/pageCheck.ts`); `blockMuncherAsk` added to the standalone Cloud Functions table.
- `CLAUDE.md` — Cloud Functions heading 29 → 30, `blockMuncherAsk` entry added, `pageCheck` added to the `chat` CF's task-dispatch list.

### Auto-fix reverted
- **Adding `buildStudioCreditReceipts` / `buildStudioCreditDays` / `buildStudioCreditJobs` to CLAUDE.md's Firestore Collections table broke `src/features/settings/ghostChildDocs.completeness.test.ts`** (*"not probed and not excluded: buildStudioCreditReceipts, buildStudioCreditDays, buildStudioCreditJobs"*). Reverted, so `main` stays green. See the first item below.

### Needs human attention
1. **HIGH — the ghost-child delete gate does not probe the three Build Studio credit collections.** `firestore.ts` declares `buildStudioCreditReceipts`, `buildStudioCreditDays` and `buildStudioCreditJobs`, and each keys its documents on `{childId}.…`. CLAUDE.md's collection table omits them, and that omission is the only reason the UX-394 completeness test passes. `PROBED_COLLECTIONS` in `ghostChildDocs.ts` lists `buildStudioVersions` but none of the three. A duplicate child that holds credit receipts could therefore be offered for deletion. The fix is to add the three rows to CLAUDE.md **and** add each collection to `PROBED_COLLECTIONS` (the id-prefix probe shape should match `{childId}.`) or to `UNPROBED_COLLECTIONS` with a reason. This is a delete-path change, so it is filed here and not made.
2. **HIGH — npm audit (production).** Root now has 1 critical and 7 high advisories (it had 1 moderate in September), and functions also has high and critical ones. `npm audit fix` (non-breaking) reports a fix for each. The routine's Rule 8 would apply it, but that bumps lockfiles for `react-router`, `zod`, `dompurify` and `@grpc/grpc-js`, and a functions lockfile change also triggers a functions deploy on `deploy`. Under CLAUDE.md's *routines detect; humans assign*, it is left for a dependency-update run that re-verifies the full suite.
3. **CLAUDE.md prose now false:** `fileFeatureRequests` is described as *"The only code path in the repo that talks to the GitHub API"*, but `blockMuncherAsk` (via `blockMuncherAsk/githubApp.ts` / `githubPort.ts`) also does. Hand-written prose, so it is not auto-edited.
4. **CLAUDE.md Known Technical Debt sizes are out of date:** `useQuestSession.ts (2,275L)` is now 4205; `PlannerChatPage.tsx (3,942L)` is 4049; `chat.ts CF (3,108L)` is 3131; `BookEditorPage.tsx (2,437L)` is 2505; `MyAvatarPage.tsx (1,897L)` is 1983. Bundle: CLAUDE.md says the main chunk is 4.23 MB, and this build measured 4,741.00 kB. `BuildStudioEditor.tsx` (3576) is not listed.
5. **Lint:** `usePlannerAskHandoff.ts:731` unused disable directive (`--fix` would delete the comment) and `StickerLibraryTab.tsx:374` exhaustive-deps. Not applied: this routine does not change feature code.
6. **Docs-check SOFT warnings (12):** raw refs in `ArmorTab.tsx` (`xpLedger`) and `DevAdminTab.tsx` (`days`); `httpsCallable` without timeout and/or finally in `AvatarPhotoUpload`, `generateFace`, **`build-studio/blockMuncherAskClient.ts` (new)**, monthly-review `DiagnosticPanel` / `GenerateNowDialog` / `MonthlyReviewReader`, `FoundationsDiagPanel`, `AvatarAdminTab`; image input with no downscale in `PortfolioPage.tsx` and **`today/BeforeWorkPageCheckDialog.tsx` (new)**. Silent-fallback census: 162 swallowed catches across 78 files (report-only).
7. **Stale-doc check:** 77 of 82 CURRENT docs untouched for 30+ days (42 of 74 in September). Age alone does not establish staleness. The oldest are tabled above.
8. **Bundle:** the main chunk is 4,741.00 kB (1,417.75 kB gzip). Route-level `React.lazy` splitting would reduce initial load. The heaviest candidates are Three.js (avatar, blocked on ARCH-08) and the Build Studio editor.
9. **Dead exports:** not run (too slow for this budget). No dead-code claim is made.

## Test Coverage by Feature

Test files per `src/features/*` directory (`find <dir> -name '*.test.*' | wc -l`):

books 130 · today 111 · planner-chat 50 · avatar 50 · progress 48 · shelly-chat 38 · quest 31 · build-studio 29 · business 26 · settings 23 · records 21 · watch 20 · dad-lab 19 · weekly-review 18 · evaluate 14 · foundations-review 9 · workshop 8 · monthly-review 7 · evaluation 7 · review 1 · engine 1 · **0:** ui-preview, planner, not-found, login, auth

## Phases run

1–3, 4a, 4c, 4d, 5–7. 4b (dead exports) skipped for time. The functions/ standalone vitest config was not run this cycle; the root suite covers `functions/src`.

No application behavior, stored records, permissions, protected calculations, dependencies or deployment changed in this report.
