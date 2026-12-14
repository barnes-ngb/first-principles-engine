# Code Health Report — 2026-12-14

Scheduled health audit + companion fix run. Revision audited: **8a658ddf0f8ca1d63884ba1c5f8660bed1bab960** (`origin/main`, merge of PR #1998). This report replaces the 2026-09-28 snapshot (corrected 2026-10-05); that report's figures are kept below only where a comparison is useful.

## Reproducible snapshot

```text
node scripts/health-census.mjs --rev=8a658ddf0f8ca1d63884ba1c5f8660bed1bab960 --as-of=2026-12-14
```

Tracked .ts/.tsx under src and functions/src; Git blob LF lines; .test/.spec test filenames. CURRENT Markdown rows deduplicated by path; age from last reachable commit timestamp, UTC midnight; age is not proof of staleness. Full Git history is required (this run unshallowed its clone first).

| Metric | 2026-12-14 | 2026-09-28 |
| --- | ---: | ---: |
| TypeScript lines (src and functions/src) | 532314 | 382731 |
| Commits reachable from pinned revision | 4288 | 3783 |
| Test source files in those roots | 914 | 724 |
| Unique CURRENT Markdown documents | 82 | 74 |
| CURRENT documents last touched more than 30 days earlier | 77 | 42 |

Counts below that the census does not print were derived at the same revision by the command named beside each, and are over that run's own reading:

| Metric | Value | Derived by |
| --- | ---: | --- |
| Cloud Functions exported | 30 | names inside every `export { … }` in `functions/src/index.ts` (listed under *Doc accuracy*) |
| Chat task types (`CHAT_TASKS` keys) | 23 | keys of `CHAT_TASKS` in `functions/src/ai/tasks/index.ts` (`chat` and `generate` share `handleChat`) |
| Routes (`path:` entries) | 41 | `grep -c 'path:' src/app/router.tsx` |
| Main JS chunk | 4,741.00 kB (1,417.75 kB gzip) | `npm run build` output, `dist/assets/index-*.js` |

## Build status

| Check | Status | Notes |
|-------|--------|-------|
| **Build** | ✅ PASS | `tsc -b && vite build`, built in ~30s. Fresh sandbox needed `npm ci` at root and in `functions/`. |
| **Lint** | ⚠️ 2 WARNINGS, 0 errors | `StickerLibraryTab.tsx:374` — `react-hooks/exhaustive-deps` (`stickers` conditional should be memoised); `usePlannerAskHandoff.ts:731` — unused `eslint-disable` directive (`--fix` would remove it). The three `sessionTimer` warnings from the September report are gone. |
| **Tests (root `vitest run`)** | ✅ PASS | **913 test files, 14,467 passed, 0 failed, 1 skipped** (the opt-in `docs:ledger-sweep` probe). Duration ~14.5 min on 4 cores. |
| **TypeScript** | ✅ PASS | `tsc -b` inside the build is clean, so there are no orphaned imports. |
| **`npm run docs:check`** | ✅ PASS | All HARD checks pass; 12 SOFT warnings (`raw-refs`, `remote-timeout-finally`, `image-downscale`). Resilience census: 8 remote-guard · 2 image-downscale · 162 silent catches. |
| **npm audit (prod, root)** | ❌ 11 (1 critical, 7 high, 3 moderate) | **Worse than September (1 moderate).** See *Needs human attention*. |
| **npm audit (prod, functions)** | ❌ 15 (3 critical, 4 high, 8 moderate) | **Worse than September (3 moderate).** See *Needs human attention*. |

## Doc accuracy

### Stats (MASTER_OUTLINE "Scale" block)
The block was pinned to the 2026-09-28 revision. It now reads the census output above (auto-fixed).

### Referenced files
Every `.ts/.tsx/.md/.json/.mjs` named in `CLAUDE.md`, `docs/MASTER_OUTLINE.md` and `docs/DOCUMENT_INDEX.md` resolves, except names that the docs themselves describe as deleted, removed or historical: `AGENTS.md` (mentioned inside a review-doc description), `PARENT_EXPERIENCE_AUDIT.md` and `PARENT_EXPERIENCE_ALIGNMENT_PLAN.md` (struck-through REMOVED rows), `CreativeTimeLog.tsx` / `QuickCaptureSection.tsx` / `.test.tsx` (MASTER_OUTLINE history rows about the consolidation that removed them), `components/ChildSelector.tsx` and `scanAdvance.ts` (CLAUDE.md states both were deleted). No action needed. The September finding about `captureRowWrite.ts` is resolved — CLAUDE.md now names `dayChecklistRowWrite.ts`.

### Navigation (AppShell.tsx vs MASTER_OUTLINE)
Code had two entries the outline lacked, on both menus: **Stonebridge** (`/stonebridge`) and **Build Studio** (`/build-studio`, opt-in gated). Auto-fixed.

### Cloud Functions
30 exported. `blockMuncherAsk` (`functions/src/blockMuncherAsk/callable.ts`) was missing from CLAUDE.md (which said *29 exported*) and from SYSTEM_PROMPTS.md's standalone table. Auto-fixed.

Exported: healthCheck, chat, analyzeEvaluationPatterns, weeklyReview, generateWeeklyReviewNow, generateLearnerSynthesisNow, generateMonthlyReview, generateMonthlyReviewNow, publishMonthlyReview, unpublishMonthlyReview, auditMonthlyReviewSources, generateActivity, the 12 image functions, transcribeAudio, fileFeatureRequests, generateCompliancePack, sweepCompliancePacks, submitCatalogOrder, blockMuncherAsk.

### Chat task types
`pageCheck` (the before-work page check, `tasks/pageCheck.ts`) is in `CHAT_TASKS` but was missing from SYSTEM_PROMPTS.md's dispatch diagram and model table, and from CLAUDE.md's task lists. The registry count read *22* in CLAUDE.md and MASTER_OUTLINE. Auto-fixed (now 23).

### Collections
Three collection helpers in `src/core/firebase/firestore.ts` are **not** in CLAUDE.md's Firestore Collections table: `buildStudioCreditReceipts`, `buildStudioCreditDays`, `buildStudioCreditJobs`. **Not auto-fixed**, deliberately — see *Needs human attention* item 2. (`settings` is documented under *Settings documents*.)

### Unindexed docs
None. Every `docs/*.md` is named in DOCUMENT_INDEX.md.

### CURRENT docs not touched in 30+ days
77 of 82. The age alone does not show that a doc is out of date. Oldest by days since last commit:

| Document | Age in whole days |
| --- | ---: |
| `ENGINE_V2.md` | 285 |
| `KNOWLEDGE_MINE_BRIEF.md` | 266 |
| `WEEKLY_CONUNDRUM_ARC.md` | 260 |
| `HERO_HUB_ANIMATION_TUNING.md` | 250 |
| `STONEBRIDGE_BIBLE.md` | 250 |
| `WORKBOOK_ACTIVITYCONFIG_BACKFILL.md` | 250 |
| `first-principles-system-review.md` | 250 |
| `SCRIPT_CONVENTIONS.md` | 246 |
| `investigations/backend-reliability-assessment.md` | 245 |
| `DESIGN_SKIP_SYSTEM_V2_2026-04-09.md` | 236 |
| `EVALUATION_METHODOLOGY_2026-04.md` | 211 |
| `EVALUATION_SYSTEM_FULL_SWEEP_2026-05.md` | 210 |
| `PROFILE_LIMITS_AUDIT.md` | 202 |
| `DESIGN_MONTHLY_REVIEW_BOOK.md` | 201 |
| `design-pass-v1/copy-pass-audit.md` | 201 |

STALE-CHECK: each row above is marked CURRENT and untouched for 200+ days. Human: verify whether the content is still accurate, or mark it STALE / HISTORICAL.

## Largest TypeScript files (census top 15, including tests)

| File | Lines (2026-12-14) | 2026-09-28 |
| --- | ---: | ---: |
| `src/features/quest/useQuestSession.ts` | 4205 | 2275 |
| `src/features/planner-chat/PlannerChatPage.tsx` | 4049 | 3942 |
| `src/features/build-studio/BuildStudioEditor.tsx` | 3576 | — (new) |
| `functions/src/ai/chat.ts` | 3131 | 3108 |
| `src/features/records/records.logic.test.ts` | 3027 | 3027 |
| `src/features/build-studio/BuildStudioEditor.behavior.test.tsx` | 3025 | — (new) |
| `src/features/shelly-chat/useShellyChatActions.logic.test.ts` | 2936 | 2936 |
| `src/features/quest/useQuestSession.saveRecovery.test.tsx` | 2801 | — |
| `src/features/shelly-chat/plannerAskHandoff.route.test.tsx` | 2585 | — |
| `src/features/books/BookEditorPage.tsx` | 2505 | 2433 |
| `src/features/planner-chat/chatPlanner.logic.test.ts` | 2350 | 2350 |
| `functions/src/ai/tasks/shellyChat.test.ts` | 2296 | 2296 |
| `src/features/quest/KnowledgeMinePage.tsx` | 2227 | — (below top 15) |
| `src/features/avatar/stonebridge/useStonebridgeProgress.recovery.test.ts` | 2136 | — |
| `src/features/build-studio/arcadeBridge.test.ts` | 2127 | — |

## Decomposition candidates

Non-test files from the table above:

- **`useQuestSession.ts` — 2275 → 4205 lines.** The largest file in the repo now; it almost doubled. CLAUDE.md's Known Technical Debt still says 2,275L.
- **`BuildStudioEditor.tsx` — 3576 lines, new since September**, and over 2,000 lines for the first time. Not in Known Technical Debt.
- **`KnowledgeMinePage.tsx` — 2227 lines**, over 2,000 for the first time. Not in Known Technical Debt.
- `PlannerChatPage.tsx` (4049, ARCH-02), `chat.ts` (3131), `BookEditorPage.tsx` (2505): grew a little. Known Technical Debt still quotes their September sizes.

## Issues found

### Auto-fixed (this run)
- `docs/MASTER_OUTLINE.md` — Scale block re-pinned to this revision with the census output.
- `docs/MASTER_OUTLINE.md` — parent and kid Navigation lines now match `AppShell.tsx`: Stonebridge added to both, and Build Studio added to both, noted as opt-in gated.
- `docs/MASTER_OUTLINE.md` — task registry row now says 23 task types (was 22).
- `docs/SYSTEM_PROMPTS.md` — `pageCheck → handlePageCheck` added to the dispatch diagram, a `pageCheck` row added to the model table, and a `blockMuncherAsk` row added to the standalone Cloud Functions table.
- `CLAUDE.md` — Cloud Functions now says 30 exported (was 29), with a `blockMuncherAsk` entry; `pageCheck` added to the `chat` dispatch list and the task-handler list; the registry now says 23 task types. These are the companion's Rule 1/2 mechanical list updates. No conventions or instructions were changed.

### Needs human attention
1. **npm audit: production high/critical advisories, both projects (HIGH).** Root: `firebase` / `@firebase/firestore` / `@grpc/grpc-js` (the fix is `firebase@13.5.0`, a **semver-major** upgrade), plus `dompurify`, `react-router`, `zod` (direct dependency), and `websocket-driver` (critical). Those last four can be fixed without a major upgrade. Functions: `@fastify/busboy`, `@grpc/grpc-js`, `body-parser`, `brace-expansion`, `cross-spawn` (critical), `proxy-addr` (critical), `websocket-driver` (critical). All of these can be fixed without a major upgrade. **`npm audit fix` was not applied.** Rule 8 commits a fix only when it clears the high/critical findings, and the root `firebase` chain needs `--force`. A lockfile bump on both projects also changes what `deploy` ships. It needs its own run with a full test pass and a functions build. Suggest one run for the non-breaking `npm audit fix` in both projects, and a separate decision on `firebase` 13.
2. **`ghostChildDocs` probe coverage gap (MEDIUM, needs a code decision).** `buildStudioCreditReceipts` (`{childId}.{projectId}.{versionId}`), `buildStudioCreditDays` (`{childId}.{YYYY-MM-DD}`) and `buildStudioCreditJobs` are child-keyed, but they are missing from CLAUDE.md's collection table. That table is the register `ghostChildDocs.completeness.test.ts` measures `PROBED_COLLECTIONS` against, so these three are invisible to the ghost-child delete probe. Adding the rows here would correctly turn that test red until each collection is added to `PROBED_COLLECTIONS` or excluded with a reason. That is a code change on a delete path, so it is filed here rather than made. The credit receipts and day buckets are records on the `hours` rail.
3. **Top-level Block Muncher collections are undocumented.** `blockMuncherAskGrants` and its siblings are top-level and Admin-only (`docs/BLOCK_MUNCHER_ASK.md`). CLAUDE.md's *Global collections* table lists only `chapterBooks`. This is documentation only, but the table's scope (client collections only, or all collections) is the owner's call.
4. **CLAUDE.md Known Technical Debt sizes are stale.** It gives useQuestSession 2,275L (now 4205), PlannerChatPage 3,942L (now 4049), chat.ts 3,108L (now 3131), BookEditorPage 2,437L (now 2505), and a main chunk of 4.23MB (the build now emits 4,741.00 kB). BuildStudioEditor and KnowledgeMinePage are not listed. That section is hand-written prose, so this run did not change it.
5. **Bundle: 4,741.00 kB main chunk (1,417.75 kB gzip).** It has grown since the FIX-253 jsPDF split measured 4,225.96 kB. Route-level `React.lazy` splitting (Three.js/avatar, Build Studio) is an architectural decision (ARCH-08).
6. **Lint: 2 warnings.** One unused `eslint-disable` directive in `usePlannerAskHandoff.ts:731`, which `eslint --fix` would remove. It was left alone because this run changes no feature code. One `exhaustive-deps` warning in `StickerLibraryTab.tsx:374` needs a reviewed `useMemo`.
7. **Dead exports: not run.** The scan is expensive and grep-based. Anything it flagged would need checking against tests and dynamic imports before removal anyway.
8. Carried over: the SOFT `docs:check` warnings (raw Firestore refs; remote-timeout/finally; image downscale) and the 162-site silent-catch census remain report-only.

## Charter alignment
Every `CHAT_TASKS` handler file loads charter context (`buildContextForTask`, `CHARTER_PREAMBLE` or `charterContext`). `chat` and `generate` both route to `tasks/chatHandler.ts`, which does. `pageCheck` reads `scan`'s slices via `buildContextForTask("scan", …)`.

## Test coverage by feature (test files under `src/features/<dir>`)

books 130 · today 111 · planner-chat 50 · avatar 50 · progress 48 · shelly-chat 38 · quest 31 · build-studio 29 · business 26 · settings 23 · records 21 · watch 20 · dad-lab 19 · weekly-review 18 · evaluate 14 · foundations-review 9 · workshop 8 · monthly-review 7 · evaluation 7 · review 1 · engine 1 · **0:** auth, login, not-found, planner, ui-preview.

The five with zero test files are thin route wrappers, the dev-only gallery, and `planner/` (TeachHelperDialog). `workshop` (8 test files for a 1,900-line page) and `engine` (1) are the thinnest real features.

## Dependency notes
See *Needs human attention* item 1. No dependency was upgraded by this run.

No application behaviour, stored records, permissions, protected calculations or deployment changed in this run.
