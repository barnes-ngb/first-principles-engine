# Code Health Report — 2026-11-30

Scheduled health audit + companion fix run. The previous report (pinned at `12ad312b`, 2026-09-28) is superseded; its comparisons below are against that pin.

## Reproducible snapshot

Revision **0703483874e316b6c9fd4a6433d2e5a29ea7246b** (`origin/main`, PR #1997 merge); as-of **2026-11-30** at UTC midnight.

```text
node scripts/health-census.mjs --rev=0703483874e316b6c9fd4a6433d2e5a29ea7246b --as-of=2026-11-30
```

Tracked .ts/.tsx under src and functions/src; Git blob LF lines; .test/.spec test filenames. CURRENT Markdown rows deduplicated by path; age from last reachable commit timestamp, UTC midnight; age is not proof of staleness. Full Git history is required (this run's clone was shallow and was unshallowed first).

| Metric | 2026-09-28 pin | This pin | Change |
| --- | ---: | ---: | ---: |
| TypeScript lines (src and functions/src) | 382731 | 531781 | +149050 |
| Commits reachable from pinned revision | 3783 | 4286 | +503 |
| Test source files in those roots | 724 | 914 | +190 |
| Unique CURRENT Markdown documents | 74 | 82 | +8 |
| CURRENT documents last touched more than 30 days earlier | 42 | 76 | +34 |

Other counts, each from the command named:

| Metric | Value | Source |
| --- | ---: | --- |
| Cloud Functions exported | 30 | every name inside `export { … }` blocks of `functions/src/index.ts` (the audit prompt's one-line grep reports 23 because it misses multi-line export blocks) |
| Chat task types | 22 | entries matching `name: handle…` in `CHAT_TASKS`, `functions/src/ai/tasks/index.ts` |
| Routes | 41 | `grep -c 'path:' src/app/router.tsx` |
| Collection helpers | 56 | `grep -cE "export const.*Collection\|export function.*Collection" src/core/firebase/firestore.ts` — agrees with `[collection-count]` (all spans == 56) |
| Main JS chunk | 4,741.00 kB (1,417.75 kB gzip) | `npm run build` output, `dist/assets/index-*.js` |
| All emitted JS | 5.3 MB | `du -ch dist/assets/*.js` |

## Build status (run on this tree)

| Check | Status | Notes |
|-------|--------|-------|
| **Build** | ✅ PASS | `tsc -b && vite build` clean (15.9 s). Fresh sandbox — `npm ci` at root and in `functions/` required. |
| **Lint** | ⚠️ 2 WARNINGS | 0 errors. (1) `src/features/settings/StickerLibraryTab.tsx:374` — `react-hooks/exhaustive-deps`, `stickers` conditional makes a `useCallback` dep change every render. (2) `src/features/shelly-chat/usePlannerAskHandoff.ts:731` — unused `eslint-disable` directive (`--fix` would remove it). The three `sessionTimer` warnings from the last report are gone. |
| **Tests (root)** | ✅ PASS | **14,448 passing, 0 failing, 1 skipped** across **913 test files** (`npx vitest run`, 679 s). Was 10,391 / 725 files. The skip is the opt-in `docs:ledger-sweep` probe. |
| **TypeScript** | ✅ PASS | `tsc -b` inside the build is clean, so there are no orphaned imports. |
| **`node scripts/check-docs-alignment.mjs`** | ✅ PASS | All HARD checks pass (ledger-ids 685 rows, ledger-shape, index-fs — 156 rows resolve and all 148 docs are indexed, ledger-anchors, collection-count, evidence-kinds, day-write-routing, ledger-status, ledger-status-contradiction). 12 SOFT warnings, listed under Needs Human Attention. |
| **Functions-only suite / rules emulator suite** | not run | `functions/` own vitest and `npm run test:rules` (needs a JVM) were outside this run's budget; CI runs both. |

## Doc accuracy

| Claim | Doc value (before) | Computed | Status |
|-------|-----------|---------------|--------|
| MASTER_OUTLINE Scale block | 2026-09-28 pin (382731 / 3783 / 724 / 74 / 42) | 531781 / 4286 / 914 / 82 / 76 | DRIFT → **auto-fixed** (re-pinned to this revision) |
| CLAUDE.md "Cloud Functions (N exported)" | 29 | 30 | ERROR → **auto-fixed** (`blockMuncherAsk` was undocumented) |
| CLAUDE.md / MASTER_OUTLINE "Chat task registry (22 task types)" | 22 | 22 | OK |
| MASTER_OUTLINE "21 total in `tasks/index.ts` registry" | 21 | 22 | ERROR → **auto-fixed** (`pageCheck` missing from the list) |
| Collection spans | 56 | 56 | OK |
| Nav (MASTER_OUTLINE vs `AppShell.tsx`) | no Stonebridge, no Build Studio | both present for parent and kid | ERROR → **auto-fixed** |

**Missing file references** (`MASTER_OUTLINE.md`, `DOCUMENT_INDEX.md`, `CLAUDE.md`): none that need action. Every hit is a deliberate mention of a removed file — `PARENT_EXPERIENCE_AUDIT.md` / `PARENT_EXPERIENCE_ALIGNMENT_PLAN.md` (index rows marked REMOVED), `components/ChildSelector.tsx` and `scanAdvance.ts` (CLAUDE.md says they were deleted), `CreativeTimeLog.tsx` / `QuickCaptureSection.tsx` (changelog history), `AGENTS.md` (prose). The last report's `captureRowWrite.ts` reference is resolved.

**Unindexed docs:** none (148 of 148 indexed).

**Stale docs:** 76 of 82 CURRENT docs were last touched more than 30 days ago. The oldest fifteen (age is not proof of staleness):

| Document | Age in whole days |
| --- | ---: |
| `ENGINE_V2.md` | 271 |
| `KNOWLEDGE_MINE_BRIEF.md` | 252 |
| `WEEKLY_CONUNDRUM_ARC.md` | 246 |
| `HERO_HUB_ANIMATION_TUNING.md` | 236 |
| `STONEBRIDGE_BIBLE.md` | 236 |
| `WORKBOOK_ACTIVITYCONFIG_BACKFILL.md` | 236 |
| `first-principles-system-review.md` | 236 |
| `SCRIPT_CONVENTIONS.md` | 232 |
| `investigations/backend-reliability-assessment.md` | 231 |
| `DESIGN_SKIP_SYSTEM_V2_2026-04-09.md` | 222 |
| `EVALUATION_METHODOLOGY_2026-04.md` | 197 |
| `EVALUATION_SYSTEM_FULL_SWEEP_2026-05.md` | 196 |
| `PROFILE_LIMITS_AUDIT.md` | 188 |
| `DESIGN_MONTHLY_REVIEW_BOOK.md` | 187 |
| `design-pass-v1/copy-pass-audit.md` | 187 |

STALE-CHECK: the docs above are marked CURRENT and untouched for 187+ days. A human should check whether each is still accurate, or mark it STALE.

## Largest TypeScript files, including tests (from the census)

| File | Lines |
| --- | ---: |
| `src/features/quest/useQuestSession.ts` | 4205 |
| `src/features/planner-chat/PlannerChatPage.tsx` | 4049 |
| `src/features/build-studio/BuildStudioEditor.tsx` | 3576 |
| `functions/src/ai/chat.ts` | 3131 |
| `src/features/records/records.logic.test.ts` | 3027 |
| `src/features/build-studio/BuildStudioEditor.behavior.test.tsx` | 3025 |
| `src/features/shelly-chat/useShellyChatActions.logic.test.ts` | 2936 |
| `src/features/quest/useQuestSession.saveRecovery.test.tsx` | 2801 |
| `src/features/shelly-chat/plannerAskHandoff.route.test.tsx` | 2585 |
| `src/features/books/BookEditorPage.tsx` | 2505 |
| `src/features/planner-chat/chatPlanner.logic.test.ts` | 2350 |
| `functions/src/ai/tasks/shellyChat.test.ts` | 2296 |
| `src/features/quest/KnowledgeMinePage.tsx` | 2227 |
| `src/features/avatar/stonebridge/useStonebridgeProgress.recovery.test.ts` | 2136 |
| `src/features/build-studio/arcadeBridge.test.ts` | 2127 |

## Decomposition candidates (non-test files, change since the 2026-09-28 pin)

Line counts from `git show <rev>:<file> | wc -l` at each pin.

| File | 09-28 | 11-30 | Change | Flag |
| --- | ---: | ---: | ---: | --- |
| `src/features/quest/useQuestSession.ts` | 2275 | 4205 | **+1930** | Grew 85% in two months. CLAUDE.md's tech-debt entry still says 2,275L. Top split candidate. |
| `src/features/build-studio/BuildStudioEditor.tsx` | — | 3576 | new | New file, already the third-largest. **First time over 2,000.** Not in CLAUDE.md tech debt. |
| `src/features/quest/KnowledgeMinePage.tsx` | 788 | 2227 | **+1439** | **First time over 2,000.** |
| `src/features/records/dataReviewExport.logic.ts` | 1776 | 2052 | +276 | **First time over 2,000.** |
| `src/features/evaluate/EvaluateChatPage.tsx` | 1241 | 1888 | **+647** | |
| `src/features/books/useBook.ts` | 987 | 1585 | **+598** | |
| `src/features/today/LogWorkCard.tsx` | — | 1683 | new | |
| `src/features/records/RecordsPage.tsx` | 1614 | 1741 | +127 | |
| `src/features/planner-chat/PlannerChatPage.tsx` | 3942 | 4049 | +107 | CLAUDE.md says 3,942L. |
| `src/features/avatar/MyAvatarPage.tsx` | 1897 | 1983 | +86 | |
| `src/features/books/BookEditorPage.tsx` | 2433 | 2505 | +72 | |
| `functions/src/ai/chat.ts` | 3108 | 3131 | +23 | |
| `functions/src/ai/evaluate.ts` | 2106 | 2106 | 0 | |

## Issues found

### Auto-fixed (audit)
- `docs/MASTER_OUTLINE.md` Scale block re-pinned from `12ad312b…`/2026-09-28 to `0703483…`/2026-11-30 (five values and the derivation command).

### Auto-fixed (companion)
- **Rule 1, undocumented task type `pageCheck`** (the before-work page check, `functions/src/ai/tasks/pageCheck.ts`). Added to `SYSTEM_PROMPTS.md`: the dispatch flow, the model table (Sonnet 5, through `modelForTask("plan")` — it has no `MODEL_BY_TASK` entry of its own) and the task→slice table (reuses the `scan` slices via `buildContextForTask("scan", …)`, with no `TASK_CONTEXT` entry of its own). Added to the CLAUDE.md `chat` dispatch list and to the MASTER_OUTLINE task list, whose count went from 21 to 22.
- **Rule 2, undocumented Cloud Function `blockMuncherAsk`** (`functions/src/blockMuncherAsk/callable.ts`). Added to the CLAUDE.md Cloud Functions list (heading count 29 → 30) and to the `SYSTEM_PROMPTS.md` standalone-function table.
- **Rule 4, nav mismatch.** The MASTER_OUTLINE Navigation section now matches `AppShell.tsx`: **Stonebridge** is in both menus, and **Build Studio** is in both, opt-in only (it sits after Game Workshop for a parent and directly after Today for a kid).

### Still needs human attention
1. **The ghost-child delete probe does not cover the three Build Studio credit collections (MEDIUM).** `buildStudioCreditReceipts`, `buildStudioCreditDays` and `buildStudioCreditJobs` all have helpers in `firestore.ts`, but none has a row in CLAUDE.md's Firestore Collections table. Rule 3 says to add those rows. Adding them makes `src/features/settings/ghostChildDocs.completeness.test.ts` fail with *"not probed and not excluded: buildStudioCreditReceipts, buildStudioCreditDays, buildStudioCreditJobs"*, so the missing rows were the only thing keeping that test green. The rows were **reverted** rather than shipped red. The proper fix is to add the three collections to `PROBED_COLLECTIONS` in `ghostChildDocs.ts` and the rows to the table, in one PR. That is a change to a delete-safety path, so it needs its own run. Practical exposure looks low: every credit document follows a `buildStudioVersions` document for the same child, and that collection is already probed. Verify this rather than relying on it.
2. **npm audit, production dependencies (HIGH).** Root: 7 issues — 5 high (`firebase`, `@firebase/firestore`, `@firebase/firestore-compat`, `@grpc/grpc-js`, `zod`), 1 moderate (`fflate`), 1 low (`dompurify`). Functions: 12 issues — 1 critical (`proxy-addr`), 4 high (`@fastify/busboy`, `@grpc/grpc-js`, `body-parser`, `brace-expansion`), 6 moderate, 1 low. The last report had 1 and 3 moderate. Rule 8 permits a non-breaking `npm audit fix`, but it was **not applied** here: it would bump the Firebase SDK and gRPC on the deployed client and functions paths inside a docs-only PR, and that belongs in a dependency run that re-verifies the build, tests and the rules suite. Full trees: root 36 (2 critical, 12 high), functions 37 (3 critical, 8 high). The critical ones not listed above are the dev-only `vitest`/`tinypool`.
3. **Bundle growth.** The main chunk is 4,741.00 kB; CLAUDE.md's tech-debt note records 4,225.96 kB after the FIX-253 jsPDF split. Route-level `React.lazy` splitting would reduce initial load. The heaviest candidates are Three.js (avatar, ARCH-08), the Build Studio editor and the curriculum map data.
4. **A CLAUDE.md claim is now false.** `fileFeatureRequests` is described as *"The only code path in the repo that talks to the GitHub API"*, but `blockMuncherAsk` (through `githubApp.ts` / `githubPort.ts`) also does. This is hand-written prose, so it was left for a human.
5. **CLAUDE.md tech-debt line counts have drifted.** `useQuestSession.ts` (says 2,275L, is 4,205), `PlannerChatPage.tsx` (3,942 → 4,049), `chat.ts` (3,108 → 3,131), `BookEditorPage.tsx` (2,437 → 2,505), `MyAvatarPage.tsx` (1,897 → 1,983). `BuildStudioEditor.tsx` and `KnowledgeMinePage.tsx` are unlisted. MASTER_OUTLINE's "Top 5 Largest Files (Current)" table (2,620 / 2,263 / 1,870 / 1,804 / 611) is older still. The prose beside each number needs judgment, so neither was rewritten.
6. **Lint (2 warnings).** The unused directive in `usePlannerAskHandoff.ts:731` can be removed with `--fix`, but it was left because this run does not edit feature code. The `StickerLibraryTab.tsx:374` dependency warning needs a `useMemo` review.
7. **Docs-alignment SOFT warnings (12).** Raw Firestore refs in `ArmorTab.tsx` (`xpLedger`) and `DevAdminTab.tsx` (`days`). `remote-timeout-finally` in `AvatarPhotoUpload`, `generateFace`, `blockMuncherAskClient` (new), `monthly-review/DiagnosticPanel`, `GenerateNowDialog`, `MonthlyReviewReader`, `FoundationsDiagPanel` and `AvatarAdminTab`. `image-downscale` in `PortfolioPage` and `BeforeWorkPageCheckDialog` (new). The silent-catch census is 162 catches across 78 files (report-only).
8. **Dead exports.** The scan was not run in this budget, so no dead-code cleanup is claimed. Verify any future hit before removing it, since an export may be used by tests or dynamic imports.

## Charter alignment

Every handler file reached from the 22 `CHAT_TASKS` entries references `buildContextForTask`, `CHARTER_PREAMBLE` or `charterContext`: **no gaps**. `pageCheck` gets the charter through the `scan` slices.

## Test coverage by feature

Feature directories with 0 test files: `auth`, `login`, `not-found`, `planner`, `ui-preview` (unchanged; all are thin route or wrapper surfaces). `engine` and `review` have 1 each. All other feature directories have tests.

## Dependency notes

See item 2 above. No dependency was changed in this run.

No application behavior, stored records, permissions, protected calculations or deployment changed in this report. Edited files: `docs/HEALTH_REPORT.md`, `docs/MASTER_OUTLINE.md`, `docs/SYSTEM_PROMPTS.md`, `CLAUDE.md`.
