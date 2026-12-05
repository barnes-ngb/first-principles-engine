# Architecture Audit — 2026-12-05

> **Type:** Monthly deep audit — scheduled firing of the *Monthly Deep Audit — Conversation Starter*.
> That prompt is written for a back-and-forth session; no human was present, so this document answers each
> agenda question with derived evidence and ends with **decisions for the owner** rather than taking them.
> **Rule followed:** inspect / validate / propose only. No code, ledger row, `MASTER_OUTLINE.md` or `CLAUDE.md`
> edit is made by this run — the proposed ledger rows and doc corrections are in §8 for the next assigned run.
> **Prior audit:** `ARCHITECTURE_AUDIT_2026-10-25.md` (window end `65ee1ab`).
> **Window covered:** `65ee1ab` → `8a658dd` (`origin/main` at run start) —
> `git diff --shortstat 65ee1ab origin/main` → **355 files changed, 108,206 insertions(+), 2,377 deletions(−)**;
> restricted to `src functions/src` → **338 files, +106,517 / −2,349**. This is the largest window on record,
> roughly double the previous one (+50,377).

---

## 0. Baseline — GREEN

Run in this environment on a fresh `npm ci` of `8a658dd`:

```
npm run build                     → PASS (tsc -b + vite build, 13.3s)
npm run lint                      → 0 errors, 2 warnings
npx vitest run                    → 913 files, 14,467 passed + 1 skipped, 0 failing (622s)
node scripts/check-docs-alignment.mjs → HARD passed · 12 SOFT warnings · [ledger-status] PASS
                                    Resilience census (DOC-09): 8 remote-guard · 2 image-downscale · 162 silent catches
```

Lint: the three long-standing `sessionTimer` warnings in `useQuestSession.ts` / `EvaluateChatPage.tsx` are
**gone**. The two remaining are `StickerLibraryTab.tsx:374` (carried from 10-25) and a new **unused
`eslint-disable`** at `src/features/shelly-chat/usePlannerAskHandoff.ts:731` (mechanical; `--fix` removes it).
`functions/` lint/tsc/test were not re-run separately by this run.

**Scale** — `node scripts/health-census.mjs --rev=<rev> --as-of=<date>` (full history required; this run
unshallowed the clone):

| Metric | 2026-11-05 (`f5db791`) | 2026-12-05 (`8a658dd`) |
| --- | ---: | ---: |
| TypeScript lines (src + functions/src) | 452,648 | 532,314 |
| Commits reachable | 4,091 | 4,288 |
| Test source files | 826 | 914 |
| CURRENT Markdown docs | 81 | 82 |
| CURRENT docs untouched > 30 days | 66 | 77 |

`HEALTH_REPORT.md` and `MASTER_OUTLINE.md` still carry the **2026-09-28** snapshot (382,731 lines). The
code base is **+39%** larger than the figure both documents print. `MASTER_OUTLINE.md`'s version header
still reads **v16 — July 16, 2026**.

---

## 1. Top 3 architectural risks

1. **Build Studio + Block Muncher arrived as a second product inside the app, with a new invariant rail.**
   `src/features/build-studio/` went from nothing to **63 files** in this window, plus
   `functions/src/blockMuncherAsk/` (`service.ts` 1,156L, `githubPort.ts` 533L) — a second code path that
   talks to GitHub, which `CLAUDE.md` still describes as *"`fileFeatureRequests` … the only code path in the
   repo that talks to the GitHub API"*. It also carries the owner's one automatic-`hours` exception
   (`buildStudioHoursCreditWrites.ts`, 1,097L). Three of its collections are **not in `CLAUDE.md`'s Firestore
   table** (§3). Risk: the most invariant-sensitive code written this quarter is the least documented.
2. **`useQuestSession.ts` nearly doubled — 2,275 → 4,205 lines** (`git show <rev>:… | wc -l` at `65ee1ab` and
   `8a658dd`), now the **largest file in the repo**, overtaking `PlannerChatPage.tsx`. The growth is save
   integrity (`fix(quest): preserve the original quest save…`, `…settle interrupted Mine starts…`,
   `…protect unfinished saves…`) and the addition pilot (`mineAdditionProbe.ts`). `KnowledgeMinePage.tsx`
   went 788 → 2,227 alongside it. `ARCH-04`'s status cell still says *"2,215L, unchanged since 2026-07-12"*.
3. **The main bundle is 4,741.00 kB (1,417.75 kB gzip) with zero route-level splitting.**
   `grep -c "lazy(" src/app/router.tsx` → **0**. That is +353 kB over 10-25's 4,388.40 kB and +515 kB over the
   post-jsPDF-split 4,225.96 kB that `CLAUDE.md` still prints. Every page — including a child-gated pilot
   editor most sessions never open — ships in the first download.

---

## 2. File growth

Files over 1,500 lines at `8a658dd`, with the `65ee1ab` figure where it moved (`git show <rev>:<file> | wc -l`):

| File | 10-25 | 12-05 | Judgement |
| --- | ---: | ---: | --- |
| `src/features/quest/useQuestSession.ts` | 2,275 | **4,205** | **Tangled — top decomposition target** |
| `src/features/planner-chat/PlannerChatPage.tsx` | 3,942 | 4,049 | Tangled (ARCH-02, seventh cycle) |
| `src/features/build-studio/BuildStudioEditor.tsx` | — | **3,576** | New; judge after the pilot settles |
| `functions/src/ai/chat.ts` | 3,129 | 3,131 | Stable; ARCH-01 seam unchanged |
| `src/features/books/BookEditorPage.tsx` | 2,433 | 2,505 | Cohesive-but-big |
| `src/features/quest/KnowledgeMinePage.tsx` | 788 | **2,227** | Grew with the hook; split with it |
| `functions/src/ai/evaluate.ts` | — | 2,106 | ARCH-51, unchanged |
| `src/features/avatar/MyAvatarPage.tsx` | — | 1,983 | Stable |
| `src/features/today/TodayPage.tsx` | — | 1,958 | UX-368 |
| `src/features/workshop/WorkshopPage.tsx` | — | 1,928 | Stable |
| `functions/src/ai/tasks/shellyChat.ts` | — | 1,919 | Stable |
| `src/features/progress/CurriculumTab.tsx` | — | 1,899 | Stable |
| `src/features/evaluate/EvaluateChatPage.tsx` | 1,241 | **1,888** | Grew +647; watch |
| `src/features/today/TodayChecklist.tsx` | — | 1,841 | UX-368 |
| `functions/src/ai/contextSlices.ts` | — | 1,638 | Stable |

**Proposed split for `useQuestSession.ts`** (the one to do this month — see §7): the hook now holds three
separable concerns — (a) the **save/resume lifecycle** that this window's six `fix(quest)` commits all
touched (original-save preservation, interrupted starts, exit guard), (b) the **question pipelines** per
domain (reading MC, comprehension, fluency, encoding, addition pilot), and (c) **session timing**. Lift (a)
into `useQuestSave.ts` first: it is the part that changed most, it carries the data-integrity risk, and its
tests already exist as fixtures for the fixes. (b) follows by domain once (a) is out.

---

## 3. Data model coherence

`CLAUDE.md`'s Firestore table vs. collection paths declared in `src/core/firebase/firestore.ts` and
`functions/src` (grep of `families/{familyId}/<name>` path comments — partial by construction, since not
every helper carries a path comment):

**In code, not in the table:** `buildStudioCreditDays`, `buildStudioCreditJobs`, `buildStudioCreditReceipts`
(and `avatars`, `settings`, which are documented elsewhere). The three `buildStudioCredit*` collections are
the receipts and job queue for the automatic `hours` credit — the compliance rail — so they are the ones
that most need a row.

**WorkbookConfig → ActivityConfig (ARCH-06):** `grep -rln workbookConfig src functions/src` (non-test) →
**25 files** still reference it. Not drifting further this window, not finishing either.

**Redundancy watch:** `programCompletionState` / `programCompletionEvents`, `nativeProgressObservations` /
`nativeProgressCorrectionMarkers`, and now three `buildStudioCredit*` collections all follow the same
*immutable-event + mutable-projection* pattern, each hand-built. Not redundant, but a pattern with three
bespoke implementations is worth one paragraph in `MASTER_OUTLINE.md` before a fourth appears.

---

## 4. AI prompt quality (plan · shellyChat · quest)

From `TASK_CONTEXT` in `functions/src/ai/contextSlices.ts:72`:

- **plan** loads 19 slices, **shellyChat** 17, **quest** 8.
- `plan` and `shellyChat` both load `learnerModel` **and** `skillSnapshot` **and** (`plan`) `mastery` +
  `recentEval` — four views of *where the child is*. The learner model's synthesis is meant to be the
  frontier; the others are its inputs. Candidate trim: drop `mastery` from `plan` if the learner model is
  `seeded`/`synthesized` (keep it as the fallback when the model is `no-data`).
- `wordMastery` is still in `plan` and `shellyChat`. FEAT-176 removed it from the story tasks because its
  *"SUGGESTION: Generate or assign…"* line is a directive. In `plan` that is appropriate; in **shellyChat** it
  is a planner instruction arriving in a conversational assistant. Worth a read against the transcript.
- `buildQuestPrompt` (`chat.ts:1528`) is still ~546 lines up to the next builder — ARCH-01's seam.

No pace/pressure language was surveyed this run (that needs a prompt-snapshot read, not a grep); recommend
the 3 prompt snapshots be read in the human session.

---

## 5. Test coverage

Feature directories with **zero** test files: `auth`, `login`, `not-found`, `planner`, `ui-preview` — all
shells or a single dialog. Coverage by directory is not the gap. The two highest-value test plans are:

1. **`useQuestSave` (after the §2 split)** — a resume after an interrupted start; two concurrent starts; exit
   mid-dig then restart; save write fails then retries. These are exactly the paths six fix commits touched
   this window; extracting them makes them testable as a pure state machine rather than through the hook.
2. **Build Studio credit end-to-end** — new eligible save → job created in the same transaction → processed
   on Records open → receipt written → daily 240-minute cap shared across Apple Dash + Lantern Cove → parent
   removal never re-credited. Check which of these already exist in `buildStudioHoursCreditWrites.*.test.ts`
   before writing; the *cap shared across both games* case is the one most likely to be missing.

---

## 6. Bundle and performance

- Main chunk **4,741.00 kB / 1,417.75 kB gzip**; split chunks only `jspdf` (386 kB), `html2canvas` (201 kB),
  `index.es` (159 kB), `purify` (29 kB). `lazy(` in `router.tsx`: **0**; `Page` imports in the router: 26.
- `three` is imported from 27 files under `src` — Hero Hub's 3D avatar, still eager (ARCH-08 blocks it).
- **Plan:** wrap route elements in `React.lazy` with one `Suspense` at the shell. First wave, by weight and by
  how rarely Today needs them: `/build-studio`, `/workshop`, `/avatar` (+ `three`), `/books/*` editor,
  `/settings`, `/records`. Today, Plan My Week and Login stay eager. Expected effect: a first load on Shelly's
  phone that downloads Today, not the whole product. A measured estimate needs one build with the split
  applied; this run did not apply it.

---

## 7. Tech debt triage

**Worse:** `useQuestSession.ts` (+1,930), `KnowledgeMinePage.tsx` (+1,439), `EvaluateChatPage.tsx` (+647),
bundle (+353 kB since 10-25).
**Better:** the three `sessionTimer` lint warnings are gone.
**Unchanged:** `PlannerChatPage.tsx` (ARCH-02, now seven cycles), `chat.ts` (ARCH-01), ARCH-06's 25 files.
**Stale in `CLAUDE.md`'s Known Technical Debt:** `useQuestSession.ts (2,275L)`, `PlannerChatPage.tsx (3,942L)`,
`BookEditorPage.tsx (2,437L)`, `MyAvatarPage.tsx (1,897L)`, *Bundle … 4.23MB*. `BuildStudioEditor.tsx`,
`KnowledgeMinePage.tsx` and `EvaluateChatPage.tsx` are absent from it.

**The one thing to fix this month: extract the save lifecycle out of `useQuestSession.ts`** (§2). It is the
fastest-growing file, the growth is data-integrity code, and it is the Knowledge Mine — the surface the
learning-loop lens already names as Lincoln's weak link. Runner-up: the route-level lazy split (§6), which is
mechanical and has been proposed every month without a run being assigned.

---

## 8. Output — proposed, not applied

### 8.1 Proposed ledger rows (for the next home-base run to file; IDs to be taken fresh then)

- **ARCH-** · Band 1 · `useQuestSession.ts` 4,205L (+1,930 in window) — extract `useQuestSave` (save/resume
  lifecycle) then per-domain pipelines. Supersedes the stale size in ARCH-04.
- **DOC-** · `CLAUDE.md` Firestore table missing `buildStudioCreditJobs` / `buildStudioCreditReceipts` /
  `buildStudioCreditDays`; *"the only code path that talks to the GitHub API"* is no longer true
  (`functions/src/blockMuncherAsk/githubPort.ts`); Known Technical Debt sizes and bundle figure stale.
- **DOC-** · `HEALTH_REPORT.md` / `MASTER_OUTLINE.md` scale tables pinned to 2026-09-28; re-pin with
  `health-census.mjs` at a current revision. `MASTER_OUTLINE.md` header still v16 (July).
- **ARCH-05 update** · main chunk 4,741.00 kB; first-wave lazy list in §6.

### 8.2 Run-prompts for the two highest-priority fixes

**Prompt A — `useQuestSave` extraction (ARCH-04 slice).**
> Read `CLAUDE.md` and the `useQuestSession.ts` history since `65ee1ab`. Extract the quest save/resume
> lifecycle (original-save preservation, interrupted-start settlement, exit guard, unfinished-save
> protection) into `src/features/quest/useQuestSave.ts` with a pure state-machine core. No behaviour change:
> every existing quest test passes unmodified, and add tests for resume-after-interrupt, concurrent start,
> exit-then-restart and failed-save retry against the extracted core. `xpLedger`, `skillSnapshots` and
> `learnerModels` writes must not move or change shape. Branch + PR, do not merge.

**Prompt B — first-wave route splitting (ARCH-05 slice).**
> Convert `/build-studio`, `/workshop`, `/avatar`, the book editor, `/settings` and `/records` routes in
> `src/app/router.tsx` to `React.lazy` with a single `Suspense` fallback in the shell; leave Today, Plan My
> Week and Login eager. Report main-chunk size before/after from the same build, and confirm no route test
> regresses. Branch + PR, do not merge.

### 8.3 Decisions for the owner

1. Is Build Studio a pilot that should be **isolated** (own chunk, own doc section) or a product line that
   should get a `MASTER_OUTLINE.md` section now?
2. Should `shellyChat` keep the `wordMastery` slice with its planner-directed *SUGGESTION* line?
3. Approve Prompt A, Prompt B, or both for this month.

No application behaviour, stored record, permission, protected calculation or deployment was changed by
this run.
