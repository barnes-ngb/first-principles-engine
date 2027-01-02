# Architecture Audit — 2026-11-29 (no-change cycle)

> **Type:** Monthly deep audit (scheduled run).
> **Auditor:** Claude Code · **Date:** 2026-11-29
> **Branch:** `claude/brave-feynman-m35lpg` · **Prompt:** `docs/review/prompts/PROMPT_ARCH_AUDIT.md`
> **Rule:** inspect / validate / propose only. No structural fixes. The only edits are the ledger
> header, one ledger row and one index entry.
> **Prior audit:** PR #1992, `ARCHITECTURE_AUDIT_2026-11.md` (2026-11-22), **not merged**. Its window ran
> `65ee1ab` → `5ee7a73`.
> **Window covered:** `5ee7a73` → `5ee7a73`, which is **empty**. `origin/main` is still `5ee7a73` (the merge
> of PR #1989) when this run started. `git rev-parse origin/main` prints the same commit that PR #1992 lists
> as its base, so there is **no code change to audit this cycle**.
>
> **Headline:** the code is the same, so the audit pipeline itself is the finding. **Four** scheduled
> monthly-audit PRs are now open and unmerged (#1928, #1942, #1971, #1992). They claim **colliding ledger IDs**,
> and three of them add a file with the same name. This is the duplicate-ID class that `DOC-30` had to repair
> for October. A fifth full audit of an unchanged tree would add a fifth copy of the same numbers. So this
> report does three things: it re-checks PR #1992's numbers on the same tree, it lists the findings that
> exist only in the older PRs, and it files the stack-up as **`DOC-33`**, with a proposed merge order.

---

## Step 0 — Baseline (re-run independently on `5ee7a73`, fresh `npm ci`)

```
npm run lint                      → 0 errors, 2 warnings (StickerLibraryTab.tsx:374, usePlannerAskHandoff.ts:731)
npx tsc -b                        → CLEAN
npx vitest run                    → 907 files, 14,281 passed + 1 skipped, 0 failing
cd functions: npm run lint        → CLEAN
cd functions: npx tsc --noEmit    → CLEAN
cd functions: npm test            → 80 files, 1,820 passed, 0 failing
npm run build                     → dist/assets/index-*.js  4,740.58 kB │ gzip: 1,417.58 kB
node scripts/check-docs-alignment.mjs → HARD passed, 11 SOFT warnings; [ledger-status] PASS
grep -c "lazy(" src/app/router.tsx → 0 · grep -c "^import" src/app/router.tsx → 37
```

**Baseline: GREEN.** Every figure matches PR #1992's Step 0 exactly, which is expected because the tree is the
same. Two runs got the same result on the same tree, so PR #1992's baseline is reproducible.

## Step 0.5 — Lenses

`npm run census:arch-audit -- --base=65ee1ab` prints the same output PR #1992 recorded. The window is empty,
so nothing new can have been added:

- **Multi-kid generality:** there are **17 name-literal sites in 15 files**, the same as before.
- **MO→TX:** no new hardcoding.
- **Learning loop:** PR #1971's `FUNC-17` still holds on this tree (see Step 2).

---

## Step 1 — Architecture & tech debt (Band 1)

`npm run census:arch-audit -- --base=65ee1ab` prints these figures, and each one matches PR #1992 §1:

- **1,045** non-test files were scanned.
- **22** files are ≥ 1,500L. The largest is `useQuestSession.ts` at **4,205L**, then `PlannerChatPage.tsx`
  at 4,049L and `BuildStudioEditor.tsx` at 3,576L.
- **78** files moved by more than 150L since `65ee1ab`.
- **5** feature directories have no test files: `auth`, `login`, `not-found`, `planner` and `ui-preview`.
  `workshop` has **45 source / 8 test** files.
- `ARCH-06`: ActivityConfig has **324 refs (81 files)** and WorkbookConfig has **38 refs (12 files)**.
- **22** `CHAT_TASKS`.

PR #1992's Band-1 judgments (`ARCH-56` useQuestSession, `ARCH-57` BuildStudioEditor, `ARCH-58` watch list,
bundle at **4,740.58 kB** with **0** `lazy(`) are **re-confirmed, not re-derived**. Nothing has changed to
alter any of them.

**Findings that appear only in the older, superseded audit PRs.** These would be lost if those PRs were
closed without salvage. Each was re-checked on this tree:

| Older PR | ID it claimed | Finding | Still true at `5ee7a73`? | In #1992? |
|---|---|---|---|---|
| #1928 | `ARCH-56` | `shelly-chat/usePlannerAskHandoff.ts` is one exported hook from line 260 to the end of the file | Yes. `grep -n "^export function use"` finds exactly one hook, at `:260`, and the census lists the file at **+1,274** | Named only in the drift list, with no row |
| #1942 | `ARCH-56` | `books/useBook.ts` holds several hooks plus a read state machine | Yes. It exports **four** hooks: `useBook` `:415`, `useBookshelf` `:1258`, `useDraftBook` `:1528`, `useCompletedBook` `:1558` | Partly. It is covered by `ARCH-58` as a watch only |
| #1971 | `FUNC-17` | The Stonebridge Mine invitation goes quiet whenever `synthesisStaleAt` is set | Yes. `mineInvitation.ts:215` reads `if (!synthesis \|\| input.model.synthesisStaleAt) return null` | **No** |
| #1971 | `FUNC-18` | The Stonebridge town reads aloud only the *thank you* replay; `speak` defaults to `false` | Yes. See `StonebridgePage.tsx:732` | **No** |

The `CLAUDE.md` tech-debt size drift (#1928 and #1942 `DOC-31`) is also fixed in PR #1992 (its `CLAUDE.md`
diff), so that one needs no salvage.

## Step 2 — Functional / UX loop (Band 2)

No code change, so no new path to trace. The open loop finding is the one PR #1971 filed and PR #1992 does
not carry. Every evidence writer stamps `synthesisStaleAt`: the field is referenced by 15 non-test files under
`src/` (`grep -rln synthesisStaleAt src | grep -v test | wc -l`). While it is set, the Stonebridge
invitation offers only queued asks and never a synthesis move. This is the "Lincoln does Knowledge Mine only
~weekly" weak link from `PROCESS_OVERVIEW.md`, seen from the other side. It stays a **design decision**.
`DOC-33` asks that it reach `main` under an ID of its own.

## Step 3 — Pedagogy & ethos (Band 3)

No code change, so there is no new prompt or surface to scan. The charter reaches all **22** `CHAT_TASKS`, the
same as PR #1992 §3.

## Step 4 — Data integrity & compliance (Band 4)

No code change. `DATA-01` holds (no change to `hoursContributions.ts` or `records.logic.ts` is possible in an
empty window). `DATA-02` is still **NEEDS-DATA**. The additive-hours invariant is unchanged.

---

## Step 5 — Ledger and recommended actions

### `DOC-33` — scheduled audit PRs are stacking unmerged, with colliding IDs (filed)

The figures below are **hand-counted from GitHub** (outside the repo), read 2026-11-29 through
`gh api repos/barnes-ngb/first-principles-engine/pulls?state=open`:

| PR | Opened | Base | New file | IDs claimed |
|---|---|---|---|---|
| #1928 | 2026-11-01 | `f5db791` | `ARCHITECTURE_AUDIT_2026-11.md` | `ARCH-56`, `DOC-31` |
| #1942 | 2026-11-08 | `8bf1f38` | `ARCHITECTURE_AUDIT_2026-11.md` | `ARCH-56`, `DOC-31` |
| #1971 | 2026-11-15 | `1f12b4b` | `ARCHITECTURE_AUDIT_2026-11-15.md` | `ARCH-57`, `FUNC-17`, `FUNC-18`, `DOC-32` |
| #1992 | 2026-11-22 | `5ee7a73` | `ARCHITECTURE_AUDIT_2026-11.md` | `ARCH-56`, `ARCH-57`, `ARCH-58`, `DOC-31` |

- `ARCH-56` is claimed **three times** with three different meanings.
- `ARCH-57` is claimed twice.
- `DOC-31` is claimed three times.
- The ledger's own rule ("only one ledger-touching run in flight at a time", §6) is broken by the schedule
  itself. The schedule fires weekly, and every run reuses `max(id)+1` from a `main` that none of the earlier
  runs have reached.

**Proposed merge order (owner's call; nothing is closed by this run):**

1. **Merge #1992.** It is the only one based on the current `main`, it supersedes the others' sizes and
   baseline, its Codex round came back clean, and it repairs the §6 table split (its `DOC-31` part 4).
2. **Close #1928 and #1942 as superseded**, after salvaging their unique findings (`usePlannerAskHandoff.ts`,
   `useBook.ts`; see the Step 1 table) into one follow-up row, under fresh IDs taken from `main` after #1992
   lands.
3. **#1971:** close it as superseded too, but carry `FUNC-17` and `FUNC-18` forward under fresh IDs.
   `FUNC-17` and `FUNC-18` do not collide with anything, but #1971's `ARCH-57` collides with #1992's.
4. **Then merge this PR.** Its only ledger change is the header bump and this row. It is the only one of the
   five that claims an ID nobody else claims (`DOC-33`, one past the highest DOC id across all open PRs, which
   is #1971's `DOC-32`).
5. **Process fix (proposal):** before writing, a scheduled audit should check for an open
   `chore: monthly architecture audit` PR. If one exists and `origin/main` has not moved past its base, the
   run should comment on that PR instead of opening a new one. Changing `PROMPT_ARCH_AUDIT.md` is a
   substantive change to how the routine works, so it is left to the human to assign.

**Mechanical fixes applied:** the ledger header's `Last audit` bump, the `DOC-33` row and the
`DOCUMENT_INDEX.md` entry. The §6 table split is deliberately **not** repaired here, because PR #1992 already
repairs it and a second repair would conflict with it.

**Recommended `PROMPT_FIX` order:** do the reconciliation above first. After that, PR #1992's own order stands:
`ARCH-05`/`ARCH-08`, a measured chunk graph and then splitting `/build-studio` and Stonebridge into their own
chunks (the bundle is **4,740.58 kB**, with 0 `lazy(`); then `DATA-13`; then `DOC-31` + `DOC-29`.

*Repository numbers come from the commands named next to them: `npm run census:arch-audit -- --base=65ee1ab`,
`npm run build`, the test runners' own summaries, and the named `grep`s. Open-PR figures come from GitHub
(outside the repo) and are marked hand-counted, with PR numbers and the read date.*
