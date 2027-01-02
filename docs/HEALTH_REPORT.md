# Code Health Report — 2026-12-28

**In short:** The build and all tests pass. The mechanical doc gaps are fixed, and compatible security updates are applied. Nine items need a person; the first is a safety check that misses three collections.

The previous report was the September 28 snapshot (corrected October 5), so growth below covers about three months.

## Metrics

Revision **87c173912ddb72d104b4689bc922624f50dbbca7**, as of **2026-12-28** (UTC midnight). Reproduce from the repository, with full Git history and Node 22:

```text
node scripts/health-census.mjs --rev=87c173912ddb72d104b4689bc922624f50dbbca7 --as-of=2026-12-28
```

| Metric | 2026-09-28 | 2026-12-28 |
| --- | ---: | ---: |
| TypeScript lines (src and functions/src) | 382731 | 533266 |
| Commits reachable from pinned revision | 3783 | 4310 |
| Test source files in those roots | 724 | 914 |
| Unique CURRENT Markdown documents | 74 | 82 |
| CURRENT documents last touched more than 30 days earlier | 42 | 80 |

Scope: tracked `.ts`/`.tsx` under `src` and `functions/src`, Git blob LF lines, `.test`/`.spec` filenames. This audit's own commits are not included. Firestore collection helpers: 56, checked against the docs by `npm run docs:check`. Chat task types: 22. Cloud Functions exported from `functions/src/index.ts`: 30.

## Build Status

| Check | Status | Notes |
| --- | --- | --- |
| Build | PASS | `tsc -b && vite build` |
| Lint (root) | PASS, 1 warning | 0 errors; see item 7 |
| Lint and type check (functions) | PASS | No warnings |
| Tests (root) | PASS | 14,583 passing, 0 failing, 1 skipped, in 919 files |
| Tests (functions) | PASS | 1,963 passing in 83 files |
| Firestore rules suite | PASS | 46 passing in 4 files. Run with firebase-tools 15.40.0, because this sandbox has Java 21 and the current firebase-tools needs Java 25. CI already uses Java 25. |

The root and functions suites ran on `main` before any change and again with this branch's code and dependency changes, with the same counts. The rules suite ran only with the changes.

## Doc Accuracy

| Check | Result |
| --- | --- |
| `npm run docs:check` | All hard checks pass; 11 soft warnings. |
| Navigation (`AppShell.tsx` against MASTER_OUTLINE) | Build Studio and Stonebridge were missing from both menus. Fixed. |
| Task types | `pageCheck` was missing from SYSTEM_PROMPTS, CLAUDE.md and one MASTER_OUTLINE list. Fixed. |
| Cloud Functions | `blockMuncherAsk` was missing from CLAUDE.md and SYSTEM_PROMPTS. Fixed. |
| Collections | Three have no CLAUDE.md row. **Not fixed**: see item 1 below. |
| Unindexed docs | None. |
| Named files that do not exist | Only names the docs describe as removed or external (for example `components/ChildSelector.tsx`, `scanAdvance.ts`, `AGENTS.md`), and `CreativeTimeLog.tsx`, `QuickCaptureSection.tsx` and its test in MASTER_OUTLINE's history table. No action needed. |
| Orphaned imports | None; the TypeScript build passes. |

## Issues Found

### Auto-Fixed

- MASTER_OUTLINE: scale table re-pinned to this revision, both navigation lists, and the task-type list.
- SYSTEM_PROMPTS: `pageCheck` added to the registry diagram, model table, slice table and task handlers; `blockMuncherAsk` added to the standalone functions.
- CLAUDE.md: `blockMuncherAsk` added and the function count moved from 29 to 30; `pageCheck` added to its task lists.
- Dependencies: compatible security updates at the root and in `functions/`, no `--force`. Lockfiles only; no `package.json` changed. Details under Dependency Notes.

### Needs Human Attention

1. **The duplicate-child delete check does not look at three Build Studio credit collections.** `buildStudioCreditReceipts`, `buildStudioCreditDays` and `buildStudioCreditJobs` are missing from `PROBED_COLLECTIONS` in `src/features/settings/ghostChildDocs.ts`. The Dev tab uses that list to decide that nothing references a duplicate child before offering to delete it. The practical risk looks small, because a credited version also leaves a `buildStudioVersions` document, which is checked. The guard test missed it because it compares the list with CLAUDE.md's collection table, and these collections are not in that table either. Adding the rows alone fails `ghostChildDocs.completeness.test.ts`, so the rows and the code change must land together. This audit does not change feature code.
2. **Dependency advisories remain that need a breaking upgrade.** Production, root: 4 high, all from `@grpc/grpc-js` inside `firebase` 12; the fix is Firebase 13. Production, functions: none. Both projects also have 2 critical advisories in development tools (`tinypool` and `vitest`), which need Vitest 5.
3. **`useQuestSession.ts` has nearly doubled** (2275 to 4205 lines) and is now the largest file. `BuildStudioEditor.tsx` (3576) is new since the last report, and `KnowledgeMinePage.tsx` crossed 2,000 lines (now 2227). See Decomposition Candidates.
4. **CLAUDE.md is out of date in places this routine may not rewrite.** Its Known Technical Debt sizes are old for several files (`useQuestSession.ts` is listed at 2,275 lines, `ShellyChatPage.tsx` at 647 against 1151 now), and Project Structure has no entry for `src/features/build-studio/` or `src/features/review/`.
5. **Some ledger rows look stale.** FEAT-246, FEAT-247, FEAT-248 and UX-502 still read LOCAL CANDIDATE, while PRs #1984, #1989 and #1998 with matching titles have merged. `BLOCK_MUNCHER_ASK.md` is likewise indexed as a local candidate.
6. **Automated PRs are piling up.** At the time of this run, 13 were open (counted by hand from GitHub): eight architecture audits (#1928, #1942, #1971, #1992, #1993, #1999, #2002, #2008) and five test-coverage PRs (#1970, #1991, #2000, #2001, #2007). The architecture audit is titled monthly but opens a PR most weeks.
7. **Lint warnings.** One `react-hooks/exhaustive-deps` warning remains at `StickerLibraryTab.tsx:374`; it needs a person to check the hook. ESLint `--fix` removed one unused disable comment in `usePlannerAskHandoff.ts` (a comment only, no behavior change).
8. **Bundle.** The main chunk is 4,747.11 kB (1,420.08 kB gzip) before the dependency update and 4,749.49 kB (1,420.96 kB gzip) after it. Three.js is still in it; splitting it is an architecture decision (ARCH-08).

9. **`analyzeEvaluationPatterns` sends its prompt without the charter.** CLAUDE.md says charter values go into every system prompt, but `functions/src/ai/tasks/analyzePatterns.ts` calls Claude directly and never loads them. Decide whether to add the charter or record the exception.

`docs:check` also gives soft warnings. New since the last report: `blockMuncherAskClient.ts` (a callable with no `finally` in reach) and `BeforeWorkPageCheckDialog.tsx` (an image input with no downscale call in the file). Both are heuristics and need a look before any change.

STALE-CHECK: 80 of 82 CURRENT documents are untouched for more than 30 days. Age does not prove a document is wrong. The oldest are listed below. Human: verify each is still accurate, or mark it STALE.

| Document | Age in days |
| --- | ---: |
| `ENGINE_V2.md` | 299 |
| `KNOWLEDGE_MINE_BRIEF.md` | 280 |
| `WEEKLY_CONUNDRUM_ARC.md` | 274 |
| `HERO_HUB_ANIMATION_TUNING.md` | 264 |
| `STONEBRIDGE_BIBLE.md` | 264 |
| `WORKBOOK_ACTIVITYCONFIG_BACKFILL.md` | 264 |
| `first-principles-system-review.md` | 264 |
| `SCRIPT_CONVENTIONS.md` | 260 |
| `investigations/backend-reliability-assessment.md` | 259 |
| `DESIGN_SKIP_SYSTEM_V2_2026-04-09.md` | 250 |
| `EVALUATION_METHODOLOGY_2026-04.md` | 225 |
| `EVALUATION_SYSTEM_FULL_SWEEP_2026-05.md` | 224 |
| `PROFILE_LIMITS_AUDIT.md` | 216 |
| `DESIGN_MONTHLY_REVIEW_BOOK.md` | 215 |
| `design-pass-v1/copy-pass-audit.md` | 215 |

## Largest Files

Top 15, tests included, from the census script.

| File | Lines | 2026-09-28 |
| --- | ---: | ---: |
| `src/features/quest/useQuestSession.ts` | 4205 | 2275 |
| `src/features/planner-chat/PlannerChatPage.tsx` | 4051 | 3942 |
| `src/features/build-studio/BuildStudioEditor.tsx` | 3576 | not in the last top 15 |
| `functions/src/ai/chat.ts` | 3131 | 3108 |
| `src/features/records/records.logic.test.ts` | 3027 | 3027 |
| `src/features/build-studio/BuildStudioEditor.behavior.test.tsx` | 3025 | not in the last top 15 |
| `src/features/shelly-chat/useShellyChatActions.logic.test.ts` | 2936 | 2936 |
| `src/features/quest/useQuestSession.saveRecovery.test.tsx` | 2801 | not in the last top 15 |
| `src/features/shelly-chat/plannerAskHandoff.route.test.tsx` | 2585 | not in the last top 15 |
| `src/features/books/BookEditorPage.tsx` | 2505 | 2433 |
| `src/features/planner-chat/chatPlanner.logic.test.ts` | 2350 | 2350 |
| `functions/src/ai/tasks/shellyChat.test.ts` | 2296 | 2296 |
| `src/features/quest/KnowledgeMinePage.tsx` | 2227 | not in the last top 15 |
| `src/features/avatar/stonebridge/useStonebridgeProgress.recovery.test.ts` | 2136 | not in the last top 15 |
| `src/features/build-studio/arcadeBridge.test.ts` | 2127 | not in the last top 15 |

## Decomposition Candidates

Non-test files over 2,000 lines: `useQuestSession.ts` (4205), `PlannerChatPage.tsx` (4051), `BuildStudioEditor.tsx` (3576), `chat.ts` (3131), `BookEditorPage.tsx` (2505), `KnowledgeMinePage.tsx` (2227), `evaluate.ts` (2106) and `dataReviewExport.logic.ts` (2058). `LogWorkCard.tsx` (1683) is new since the last report and worth watching.

## Dead Exports

These `src/core` exports have no other reference in `src`, `functions/src` or `scripts`, tests included. Verify before removing.

`DRIVER_KEYS_HAVE_PROJECTION_SLOTS`, `findActivityConfigByCurriculum`, `resolveBookCreator`, `BUILD_STUDIO_CREDIT_SOURCE_LABEL`, `SUPPORT_LEVEL_ORDER`, `ScheduleBlockLabel`, `PIECE_POSITIONS`, `weekPlanSchema`, `parseDateInput`, `measureAsync`, `SKIN_REGIONS`

## Charter Alignment

Every handler in the chat task registry references the charter or `buildContextForTask`. The standalone `analyzeEvaluationPatterns` function references neither (item 9 above). `transcribeAudio.ts` has no system prompt.

## Test Coverage by Feature

Feature folders with no test file: `auth`, `login`, `not-found`, `planner` and `ui-preview`. `engine` and `review` have one each. Every other feature folder has at least seven.

## Dependency Notes

| Production advisories | Before | After |
| --- | --- | --- |
| Root | 1 critical, 7 high, 3 moderate | 4 high |
| Functions | 3 critical, 4 high, 9 moderate | 0 |

- **Root:** the full `npm audit fix` also moved `firebase` from 12.11 to 12.19. That cleared no advisory, and the main chunk with it was 4,979.50 kB, so `firebase` stays at 12.11.0 and only the packages with a compatible fix were updated. The remaining advisories are the same either way. Runtime packages that moved: `zod` (4.3.6 to 4.6.7), `react-router` and `react-router-dom` (7.18.2 to 7.18.8), `dompurify`, `fflate`, `protobufjs`, `set-cookie-parser`, `websocket-driver` and `websocket-extensions`.
- **Functions:** plain `npm audit fix`, run twice. The runtime packages that moved are transitive, including `express`, `proxy-addr`, `body-parser`, `qs`, `@grpc/grpc-js`, `protobufjs` and `google-auth-library`.
- **Major upgrades available:** `firebase` 13, `firebase-admin` 14, `firebase-functions` 7, `@mui/material` 9, `vite` 8, `vitest` 5, `eslint` 10, `typescript` 7, `@anthropic-ai/sdk` 1 and `openai` 7. None were attempted.
- CLAUDE.md says `npm run test:rules` needs Java 21+. The current firebase-tools needs Java 25, so that line should change.
