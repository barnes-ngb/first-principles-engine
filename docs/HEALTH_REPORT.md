# Code Health Report — 2026-12-07

## Reproducible snapshot

Revision **8a658ddf0f8ca1d63884ba1c5f8660bed1bab960** (`origin/main` at the start of this run, the merge of PR #1998); as-of **2026-12-07** at UTC midnight. This is a survey of that revision, not of the audit's own commits.

Run from the repository using Node 22 (full Git history required — the census refuses a shallow clone):

```text
node scripts/health-census.mjs --rev=8a658ddf0f8ca1d63884ba1c5f8660bed1bab960 --as-of=2026-12-07
```

Method is unchanged from the 2026-09-28 report: tracked .ts/.tsx under `src` and `functions/src`; Git blob LF lines; `.test`/`.spec` test filenames. CURRENT Markdown rows deduplicated by path; age from last reachable commit timestamp, UTC midnight; **age is not proof of staleness**.

| Metric | Value | Previous (12ad312b, 2026-09-28) |
| --- | ---: | ---: |
| TypeScript lines (src and functions/src) | 532314 | 382731 |
| Commits reachable from pinned revision | 4288 | 3783 |
| Test source files in those roots | 914 | 724 |
| Unique CURRENT Markdown documents | 82 | 74 |
| CURRENT documents last touched more than 30 days earlier | 77 | 42 |

Both columns are census output at their own pinned revision and date, so they are comparable by construction. No indexed CURRENT document is missing at this revision.

### Other counts at this revision

Each figure is the output of the command beside it, run against the working tree at the pinned revision.

| Metric | Value | Command |
| --- | ---: | --- |
| Cloud Functions exported | 30 | every name inside `export { … }` blocks in `functions/src/index.ts` (multi-line blocks included) |
| Chat task types | 22 | entries in `CHAT_TASKS` in `functions/src/ai/tasks/index.ts` |
| Collection helpers in `firestore.ts` | 56 | `grep -c "export const.*Collection\|export function.*Collection" src/core/firebase/firestore.ts`; `docs:check` `[collection-count]` agrees (`all spans == 56`) |
| `path:` entries in `router.tsx` | 41 | `grep -c 'path:' src/app/router.tsx` |

### Largest TypeScript files, including tests (census output)

| File | Lines | At 12ad312b |
| --- | ---: | ---: |
| `src/features/quest/useQuestSession.ts` | 4205 | 2275 |
| `src/features/planner-chat/PlannerChatPage.tsx` | 4049 | 3942 |
| `src/features/build-studio/BuildStudioEditor.tsx` | 3576 | — (new) |
| `functions/src/ai/chat.ts` | 3131 | 3108 |
| `src/features/records/records.logic.test.ts` | 3027 | 3027 |
| `src/features/build-studio/BuildStudioEditor.behavior.test.tsx` | 3025 | — (new) |
| `src/features/shelly-chat/useShellyChatActions.logic.test.ts` | 2936 | 2936 |
| `src/features/quest/useQuestSession.saveRecovery.test.tsx` | 2801 | — (new) |
| `src/features/shelly-chat/plannerAskHandoff.route.test.tsx` | 2585 | — (new) |
| `src/features/books/BookEditorPage.tsx` | 2505 | 2433 |
| `src/features/planner-chat/chatPlanner.logic.test.ts` | 2350 | 2350 |
| `functions/src/ai/tasks/shellyChat.test.ts` | 2296 | 2296 |
| `src/features/quest/KnowledgeMinePage.tsx` | 2227 | 788 |
| `src/features/avatar/stonebridge/useStonebridgeProgress.recovery.test.ts` | 2136 | — (new) |
| `src/features/build-studio/arcadeBridge.test.ts` | 2127 | — (new) |

"At 12ad312b" is `git show 12ad312b…:<file> | wc -l`; a dash means the file did not exist there.

### Decomposition candidates (non-test files over 2,000 lines at this revision)

- **`useQuestSession.ts` — 4205, up from 2275.** Grew by 1930 lines since the last report and is now the largest file in the repo. CLAUDE.md's Known Technical Debt entry still reads 2,275L. Splitting by quest domain was already suggested there; the growth makes it more pressing.
- **`BuildStudioEditor.tsx` — 3576, new.** Crossed 2,000 lines for the first time (did not exist at the previous revision). Not mentioned in Known Technical Debt.
- **`KnowledgeMinePage.tsx` — 2227, up from 788.** Crossed 2,000 lines for the first time. Not mentioned in Known Technical Debt.
- `PlannerChatPage.tsx` 4049 (CLAUDE.md says 3,942L), `chat.ts` 3131 (says 3,108L), `BookEditorPage.tsx` 2505 (says 2,437L), `evaluate.ts` 2106, `dataReviewExport.logic.ts` 2052 — existing candidates; the prose sizes in CLAUDE.md lag.

### Oldest indexed CURRENT documents (census output)

Age measures the last reachable commit timestamp, not content accuracy. Stable reference documents may appropriately remain untouched.

| Document | Age in whole days |
| --- | ---: |
| `ENGINE_V2.md` | 278 |
| `KNOWLEDGE_MINE_BRIEF.md` | 259 |
| `WEEKLY_CONUNDRUM_ARC.md` | 253 |
| `HERO_HUB_ANIMATION_TUNING.md` | 243 |
| `STONEBRIDGE_BIBLE.md` | 243 |
| `WORKBOOK_ACTIVITYCONFIG_BACKFILL.md` | 243 |
| `first-principles-system-review.md` | 243 |
| `SCRIPT_CONVENTIONS.md` | 239 |
| `investigations/backend-reliability-assessment.md` | 238 |
| `DESIGN_SKIP_SYSTEM_V2_2026-04-09.md` | 229 |
| `EVALUATION_METHODOLOGY_2026-04.md` | 204 |
| `EVALUATION_SYSTEM_FULL_SWEEP_2026-05.md` | 203 |
| `PROFILE_LIMITS_AUDIT.md` | 195 |
| `DESIGN_MONTHLY_REVIEW_BOOK.md` | 194 |
| `design-pass-v1/copy-pass-audit.md` | 194 |

STALE-CHECK: 77 of the 82 CURRENT documents were last touched more than 30 days ago. Human: verify whether the content is still accurate, or relabel. Not auto-fixed (Rule 6).

## Build status

Phase 2 ran against the pinned revision **before** any audit edits, after a fresh `npm ci` at the root and in `functions/`.

| Check | Status | Notes |
| --- | --- | --- |
| **Build** | ✅ PASS | `tsc -b && vite build`. Main chunk `index-*.js` **4,741.00 kB / 1,417.75 kB gzip** (from Vite's own output); `jspdf` remains a separate on-demand chunk (385.99 kB). |
| **Lint** | ⚠️ 2 WARNINGS, 0 errors | `StickerLibraryTab.tsx:374` — `react-hooks/exhaustive-deps` (a `stickers` conditional destabilises a `useCallback`); `usePlannerAskHandoff.ts:731` — unused `eslint-disable` directive for `react-hooks/set-state-in-effect`. The three `sessionTimer` warnings from the last report are gone. |
| **Tests (root)** | ✅ PASS at the pinned revision | 913 files, 14,466 passing, 1 skipped. The one failure in this run (`ghostChildDocs.completeness.test.ts`) was caused by this audit's own in-flight edit to CLAUDE.md, which was then reverted. At the pinned revision that file passes 7/7 (re-run on a clean tree). See *Needs human attention* §1. |
| **`docs:check`** | ✅ HARD checks pass | 12 SOFT warnings (raw refs, remote timeout/finally, image downscale). See below. |

Verification of the **pushed** tree (docs edits plus the lockfile commit) is recorded under *Verification of the pushed tree* at the end of this report.

## Doc accuracy

### Stats (MASTER_OUTLINE) — auto-fixed

The Scale block was re-pinned from 12ad312b / 2026-09-28 to 8a658ddf / 2026-12-07. Every value is census output (table above).

### Referenced files

Every `.ts/.tsx/.md/.json/.mjs` named in `MASTER_OUTLINE.md`, `DOCUMENT_INDEX.md` and `CLAUDE.md` resolves, except names that the docs mention **as deleted or removed**: `CreativeTimeLog.tsx`, `QuickCaptureSection.tsx` / `.test.tsx`, `components/ChildSelector.tsx`, `scanAdvance.ts`, `PARENT_EXPERIENCE_AUDIT.md`, `PARENT_EXPERIENCE_ALIGNMENT_PLAN.md` (struck through as REMOVED). `AGENTS.md` is named only inside a DOCUMENT_INDEX description. None of these is a defect. The previous report's `captureRowWrite.ts` reference has since been corrected.

### Navigation — auto-fixed

`AppShell.tsx` carries **Stonebridge** (both menus) and **Build Studio** (both menus, shown only behind the per-child opt-in). MASTER_OUTLINE listed neither. Both were added in code order, and the existing annotations were kept.

### Indexing

`docs:check` `[index-fs]`: every doc is indexed and every index row resolves. A shell sweep of `docs/*.md` against `DOCUMENT_INDEX.md` found nothing unindexed.

### Task types

`pageCheck` (the prospective before-work page check, `tasks/pageCheck.ts`) is in `CHAT_TASKS` but was missing from SYSTEM_PROMPTS.md's registry and from MASTER_OUTLINE's "21 total" list. Both are fixed (see Auto-fixed). CLAUDE.md's `chat` dispatch list and its `functions/src/ai/tasks/` prompt-file list still omit `pageCheck`. See *Needs human attention*.

### Cloud Functions

`blockMuncherAsk` (FEAT-249) is exported but was absent from CLAUDE.md's list, which read "29 exported". Fixed (see Auto-fixed).

### Collections

There are three collection helpers that CLAUDE.md's Firestore table does not name: `buildStudioCreditJobs`, `buildStudioCreditReceipts` and `buildStudioCreditDays`. These were **not** auto-fixed. See *Needs human attention* §1.

## Issues found

### Auto-fixed
- `docs/MASTER_OUTLINE.md` Scale block re-pinned to the census at 8a658ddf / 2026-12-07.
- `docs/MASTER_OUTLINE.md` Navigation: added Stonebridge (parent + kid) and Build Studio (parent + kid, opt-in noted).
- `docs/MASTER_OUTLINE.md` task list: "21 total" → "22 total", with `pageCheck` added (registry count is 22).
- `docs/SYSTEM_PROMPTS.md` registry diagram: added `pageCheck → handlePageCheck`.
- `CLAUDE.md` Cloud Functions: "29 exported" → "30 exported", and added a `blockMuncherAsk` entry, described from `functions/src/blockMuncherAsk/callable.ts`.
- **npm (Rule 8)**: the production audit showed high and critical advisories, so a non-breaking `npm audit fix --omit=dev` was run in both packages. These are lockfile-only changes in their own commit; `package.json` is untouched.
  - **Root, prod:** 10 → 4 (was 2 moderate, 7 high, 1 critical; the remaining 4 high are all the `@grpc/grpc-js` ≤1.13.5 chain, which needs `--force`). Notable resolved versions: `firebase` 12.11.0 → 12.19.0 (`@firebase/firestore` 4.13.0 → 4.17.2), `react-router(-dom)` 7.18.2 → 7.18.7, `dompurify` 3.4.13 → 3.5.1, `zod` 4.3.6 → 4.6.7, `websocket-driver` 0.7.5 → 0.8.3, `fflate` 0.8.2 → 0.8.4.
  - **functions, prod:** 14 → 2 moderate (`qs` under `body-parser`). All bumps are transitive (`@grpc/grpc-js` 1.14.4 → 1.14.7, `google-auth-library`, `@fastify/busboy`, `fast-xml-parser`, …).
  - **The Firestore rules emulator suite (`npm run test:rules`, needs a JVM) was not run here.** A Firebase client SDK minor bump is exactly what that suite exists for, and CI runs it as its own job. If CI is not green, revert the lockfile commit on its own.

### Needs human attention
1. **Ghost-child probe gap for the Build Studio credit collections.** Adding the three missing `buildStudioCredit*` rows to CLAUDE.md's collection table made `src/features/settings/ghostChildDocs.completeness.test.ts` fail: `not probed and not excluded: buildStudioCreditJobs, buildStudioCreditReceipts, buildStudioCreditDays`. Those collections are keyed by a `{childId}.…` document id, and the UX-394 ghost-child delete probes every collection CLAUDE.md declares. Because the table omits them, the guard is silent, and a ghost-child delete never asks whether any credit receipt, day bucket or job references the id. The doc fix was **reverted** because it requires a feature-code decision in `ghostChildDocs.ts`: add each to `PROBED_COLLECTIONS`, or to `UNPROBED_COLLECTIONS` with a reason. Note that their id is `{childId}.{…}` (a dot), not `{childId}_{…}`, so check that the prefix-range probe shape covers it. This touches a delete-safety rail and the hours credit rail, so it is propose-and-confirm.
2. **CLAUDE.md omits `pageCheck`** in the `chat` CF's dispatch list and in the `functions/src/ai/tasks/` prompt-file list. CLAUDE.md is hand-maintained beyond Rules 2–3, so this was left alone.
3. **CLAUDE.md Known Technical Debt sizes lag.** `useQuestSession.ts` reads 2,275L (actual 4205); `PlannerChatPage.tsx`, `chat.ts`, `BookEditorPage.tsx` and `MyAvatarPage.tsx` (1983) are also behind. `BuildStudioEditor.tsx` and `KnowledgeMinePage.tsx` are not listed. The bundle line reads 4.23MB; this build's main chunk is 4,741.00 kB.
4. **Lint.** The unused directive at `usePlannerAskHandoff.ts:731` is `--fix`-able, but it is a feature file and both prompts forbid feature-code changes, so it was left alone. The `StickerLibraryTab.tsx:374` deps warning needs a `useMemo` review.
5. **npm `--force` remainder.** Root has 4 high (`@grpc/grpc-js` via the firebase/firebase-tools chain) and functions has 2 moderate (`qs`). These need a breaking upgrade and were left for a human.
6. **Bundle.** The main chunk is 4,741.00 kB (1,417.75 kB gzip). Route-level `React.lazy` splitting would reduce the initial load; Three.js (avatar) remains the heaviest candidate (ARCH-08). This is an architectural decision.
7. **Dead-export scan (Phase 4b) not run** within the time budget. No dead-code claim is made.
8. **`docs:check` SOFT warnings.**
   - Raw refs: `ArmorTab.tsx` (`xpLedger`) and `DevAdminTab.tsx` (`days`).
   - Remote timeout/finally: `AvatarPhotoUpload`, `generateFace`, **`build-studio/blockMuncherAskClient.ts` (new)**, monthly-review `DiagnosticPanel` / `GenerateNowDialog` / `MonthlyReviewReader`, `FoundationsDiagPanel`, `AvatarAdminTab`.
   - Image downscale: `PortfolioPage` and **`today/BeforeWorkPageCheckDialog.tsx` (new)**.
   - The silent-catch census reports 162 swallowed catches across 78 files. It is report-only, and `BuildStudioEditor.tsx` leads with 9.

## Charter alignment

Every `CHAT_TASKS` handler file references `buildContextForTask`, `CHARTER_PREAMBLE` or `charterContext`. That includes `pageCheck.ts`, which reuses the `scan` slices, and `chatHandler.ts`, which serves `chat` and `generate`. Nothing was flagged.

## Test coverage by feature

There are five feature directories with no test file: `auth`, `login`, `not-found`, `planner` (TeachHelperDialog only) and `ui-preview` (dev-only gallery). The same set was reported last cycle; all are thin shells. `engine` and `review` have one test file each.

## Verification of the pushed tree

Run after a fresh `npm ci` in both packages, on the tree carrying every edit and the updated lockfiles. Only this report was rewritten after the run started, and no test or build step reads it; `docs:check` was re-run after that last edit.

| Check | Result |
| --- | --- |
| Build | ✅ PASS. Main chunk **4,962.53 kB / 1,480.90 kB gzip**, up from 4,741.00 / 1,417.75 at the pinned revision. That is +221.53 kB (+63.15 kB gzip), attributable to the `firebase` 12.11 → 12.19 client SDK bump. It is the cost of the audit fix and should be weighed against it. |
| Lint | ⚠️ the same 2 warnings, 0 errors |
| Tests (root) | ✅ 913 files: 14,467 passing, 1 skipped, 0 failing |
| `functions` build | ✅ PASS |
| Tests (`functions/`, its own config) | ✅ 83 files, 1,956 passing |
| `docs:check` | ✅ HARD checks pass; `[ledger-status]` reports no row claiming an open PR |
| `npm run test:rules` | not run (needs a JVM); it runs as its own CI job |
