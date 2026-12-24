# Child-switch surface census — 2026-09-10 (UX-329)

**Every mounted editor a change of `activeChildId` can re-target, what it does about it, and why.**

Run: `AUDIT-222`. Ledger row: `UX-329` (opened by FIX-220's Codex round 5, closed by this run).
Owner decision, 2026-09-09: *shell rule, all surfaces classified, the P1s fixed.*

---

## 1. Why this document exists

`UX-324` made the active child changeable from the app shell. Five Codex rounds on PR #1817 then found
**the same class of defect in a different mounted editor each time**: a generated story re-filed under
the newly-selected child, a Workshop wizard following the switch instead of staying with the child it
started for, a dirty goal stack saved onto another child's record, a creative timer crediting its
minutes to whoever was active when it stopped. Six were fixed, one per round. Round 5 named three more
and said the honest thing:

> five rounds have each found more, the per-surface answers are each different, and bounding this
> needs a rule at the shell rather than another patch.

The reason it was found one round at a time is that **nothing in the repo knew the list existed**. A
seventh surface could join it tomorrow and nothing would notice. So this document is a **registry**,
not a report: it is derived from the source by a committed script, and a test fails when a surface
joins the class without declaring what a switch means for it.

**It is not a claim that the class is closed.** It is a claim that the class is now *enumerated*, that
each member has an answer on record, and that the next member cannot arrive silently.

## 2. How to read it, and how to keep it

- The registry is the **table in §5**. One row per derived candidate, six columns, **no blank cells**.
- The candidate set is derived by `src/test/childSwitchSurfaces.ts` and printed by
  `npm run census:child-switch`. Every number in this document is that script's output, pasted.
- `src/test/childSwitchSurfaces.invariant.test.ts` fails when a candidate has no row, when a row names
  a file that no longer exists **or one that is no longer a candidate**, when a row is malformed or has
  a blank cell, when a verdict is not one of the five **or names one without saying why**, and when the
  table parses to nothing at all. The last three were added by review rounds on this PR — the guard's
  own gaps were the most valuable findings it produced.
- **Adding a surface?** Add its row in the same PR. That is the point: a verdict is declared when the
  surface is written, not when a reviewer finds it.

The **Verdict** column states what the surface does today where it is settled, and what it **must do**
where the row is still open — an open row names its ledger id in the Severity column.

**`DOC-25` unblocks three of the P1s this document filed.** `UX-336`, `UX-339` and `UX-340` each read
*FILE, DO NOT FIX* because their fix touches `xpLedger`, `hours`, `skillSnapshots` or
`hoursAdjustments` — rails that were propose-and-confirm without exception when §7 was written. The
owner's 2026-09-10 decision (`CLAUDE.md` › **Attribution-only fixes are pre-authorised**) pre-authorises
a change that alters only **whose** a record is, so those three no longer wait on a decision; their
verdicts, severities and rows are unchanged, and `FIX-223` is the run that implements them.

## 3. The five verdicts

This vocabulary is the run's main product. *"The per-surface answers are each different"* is true, and
the answers repeat — they just had no names, so each round re-derived one from scratch.

| Verdict | The work is… | So the surface… | Precedent |
|---|---|---|---|
| **BIND** | unsaved and expensive to recreate | binds the **write** to the identity the work was created under, and says so before the tap | `CreateSightWordBook` (a generated story cost a paid call); `useCreativeTimer.ownerChildId` |
| **HIDE** | already persisted under its own child | stops rendering for the new child and is restored on switching back — nothing is written, so nothing is lost | `WorkshopPage` |
| **RESET** | cheap to retype | re-seeds from the new child, clears `dirty`, and **makes the loss visible** | `GoalBuilder`; `QuickAddHours` |
| **GATE** | not readable yet, or the read **failed** | is not editable at all — a failed read is **not** an affirmative empty result | `useBusinessGoal` (Codex round 5) |
| **SAFE** | carried with its own id, or not carried at all | needs nothing — **and the row says why**, with the line that makes it true | most data hooks |

Two rules the vocabulary encodes, both learned the hard way:

1. **The safe default is that persisted work stays with the identity it was started for, and unsaved
   work is re-seeded with the loss made visible** (DOC-24's rail).
2. **An unexplained SAFE is the row that comes back as a P1.** Every SAFE below names the mechanism —
   a document id, a captured ref, a gate its host renders, or a capability that makes switching
   impossible.

## 4. The numbers

All derived. `npm run census:child-switch`, **as AUDIT-222 ran it on 2026-09-10**. The paragraphs
below do arithmetic on this block, so it is kept exactly as it was read; the current reading follows
it.

```
source files scanned (non-test, under src/, excluding src/test/): 752
files reading useActiveChild: 69
candidates: 94 (hook arm 42, prop arm 52)
files rendering an in-page <ChildSelector>: 8
feature files referencing setActiveChildId (any in-page child control): 13
census rows: 94
by verdict: {"BIND":6,"HIDE":3,"RESET":19,"GATE":10,"SAFE":56}
by severity: {"P1":5,"P2":6,"P3":3,"—":80}
```

Read that as: **94 surfaces classified**, **56 SAFE with a stated reason**, and **38 that a switch
genuinely reaches and that therefore had to decide something**.

The verdict tally counts the **prescribed** answer, so a row reading *"GATE needed"* is counted as a
GATE; the **Severity** column is what separates settled from open, and the two tallies are the same
split seen from either side. Doing the arithmetic on the block above: `94 − 56 SAFE = 38` deciding
rows; `5 P1 + 6 P2 + 3 P3 = 14` of them are **open**; `38 − 14 = 24` need no further work, of which
**4 are fixed in this run** (`RecordsPage`, `SaleEntryForm`, `KitBuilderForm`, `CertificateScanSection`)
and **20 were already answered** — the six PR #1817 fixes plus fourteen surfaces whose hosts already
gate or re-key them. The 80 dashes in the severity tally are the 56 SAFE rows plus those 24.

### Re-derived 2026-09-11 (AUDIT-228)

Same command, on Today's walkthrough branch. Pasted, not retyped:

```
source files scanned (non-test, under src/, excluding src/test/): 765
files reading useActiveChild: 69
candidates: 94 (hook arm 42, prop arm 52)
files rendering an in-page <ChildSelector>: 8
feature files referencing setActiveChildId (any in-page child control): 13
census rows: 94
by verdict: {"BIND":6,"HIDE":3,"RESET":18,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":4,"P3":2,"—":88}
census problems: 0
```

Three things moved, and none of them is the candidate set — still **94**, still every row filled.

- **`P1: 5 → 0`** happened on `main` before this run: `FIX-223` implemented `UX-336` / `UX-339` /
  `UX-340` under `DOC-25`'s attribution-only authorisation, and `FIX-220`'s remaining rows closed with
  them. The block above was simply never re-pasted, which is the ordinary way a derived number goes
  stale and the reason this section now carries a date.
- **`P2: 6 → 4`, `P3: 3 → 2`** are this run: `UX-342` (`LessonVideoDialog`, the `hours` rail) and
  `UX-343` (Today's dialog stack, and `useUnifiedCapture` with it) are fixed, so three rows lose their
  ledger id.
- **`RESET: 19 → 18`, `SAFE: 56 → 57`** is the one verdict that genuinely changed rather than settling:
  `useUnifiedCapture` was prescribed RESET on the reading that its writes take the live `childId`. They
  do not — `handleUnifiedCapture` is a `useCallback` over `childId`, so an invocation already running
  keeps the child it was tapped for, and every collection it writes comes from that closure. Its one
  shared write was the day-log lane, and `UX-357` closes that at the lane. The row is **SAFE with the
  line that makes it true**, which is what rule 2 above demands of every SAFE.

**Three of those SAFE rows were wrong, and a review round found them (`UX-344`, `UX-345`).** They are
the reason rule 2 above is written the way it is, so they are corrected in place rather than quietly
edited: `useSkillMap` (I checked `updateSkillMap`, which has no caller, and missed `updateNodeStatus`,
which `LearningMap` calls), `LearningMap` (the document *reference* is rebuilt from the live child;
the *payload* is the previous child's whole skill map) and `useDailyPlan` (the row named the loaded
document as the only thing carried over and then dismissed it — it is spread into the write). All
three were re-filed as GATE P1s and are now fixed. **A registry whose SAFE rows are wrong is worse
than no registry**,
which is this document's own thesis turned on itself; the corrections are the most important lines in
it.

**The candidate set grew from 80 to 94 during review**, and that is the most useful thing in this
document. Codex round 1 on PR #1820 found the first heuristic silent on `CertificateScanSection`,
which holds a scanned certificate awaiting Confirm and delegates its `activityConfigs` /
`skillSnapshots` write through a **positional** argument (`applyUpdate(familyId, activeChildId,
pendingResult)`) rather than an object field. So the census reported green over a live P1 — the
`[ledger-shape]` failure mode this guard was explicitly built to avoid, reproduced on its first
outing. The heuristic gained a positional-argument arm rather than that one file being added by hand,
which cost 14 more rows, all SAFE or already answered.

**What is still open after `FIX-223`: 11 items under 10 ids.** Nine are the registry rows the block
above counts (`6 P2 + 3 P3`) and two are §5b second-editor rows the script cannot see (`UX-334`,
`UX-337`) — `UX-340`, the third of those, is fixed. The ids are `UX-331`, `UX-332`, `UX-333`,
`UX-334`, `UX-335`, `UX-337`, `UX-338`, `UX-341`, `UX-342`, `UX-343`; ten ids for eleven items,
because `UX-343` covers two registry rows — `TodayPage` and the capture hook mounted inside it, which
are the same dialog stack on the same page. (`AUDIT-222` filed 14 items under 13 ids, and `UX-344`
covered the `useSkillMap` / `LearningMap` pair, one defect seen from the hook and from its only
caller.)

The two arms are how the surface comes by the identity it writes with — `useActiveChild` directly
(**hook**, 42) or a `childId` handed down by a caller (**prop**, 52). Both are in the class: the
switch reaches a prop-threaded editor **through** its parent, and two of this run's four fixes
(`SaleEntryForm`, `KitBuilderForm`) are prop-arm surfaces that a hook-only heuristic could not see.

### Re-derived 2026-09-11 (FIX-231 — the switcher is back ON)

Same command, on the branch that flips `CHILD_SWITCHER_ENABLED` to `true` and makes Today's
`ContextBar` render the same chip. Pasted, not retyped:

```
source files scanned (non-test, under src/, excluding src/test/): 778
files reading useActiveChild: 73
candidates: 94 (hook arm 42, prop arm 52)
files rendering an in-page <ChildSelector>: 9
feature files referencing setActiveChildId (any in-page child control): 15
census rows: 94
by verdict: {"BIND":6,"HIDE":3,"RESET":18,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":4,"P3":2,"—":88}
census problems: 0
```

**The candidate set did not move — still 94, still every row filled, still `P1: 0`** — which is the
property the flip rests on. (This block was pasted before review round 2 closed `UX-333`; the reading
after that fix is `BIND: 7`, `RESET: 17`, `P3: 1`, pasted in §7.) What moved is the denominator: three new non-test source files (the
`UX-394` profile-child seed, the duplicate-document survey and the shared canonical-children read)
and two more files *naming* `useActiveChild`, both of which name it in prose rather than calling it
(`ContextBar`'s new docblock says why the chip reads the hook instead of the prop it is handed).
`ContextBar` itself is **not** a candidate: it holds no child-scoped editable state and performs no
write, which is why it has no row — the heuristic over-matches on purpose and still does not reach a
component that renders a chip and four navigation icons.

**The header switcher is now ON** (`CHILD_SWITCHER_ENABLED === true`, `FIX-231`, owner decision
2026-09-11), so the shell route into every surface below is open — and since `UX-362` so is Today's
`ContextBar`, which renders the same chip. That is a widening, and it is taken deliberately: `UX-329`
**bounded** the class rather than patching a seventh member of it, `FIX-223` cleared the P1s, and the
rows still open sit on avatar, admin and dialog surfaces that **each carry their own in-page child
control** — so they were already reachable with the constant `false`. The switcher widens the reach;
it did not create them. **9** pages render an in-page `<ChildSelector>` and **15** feature files hold
some in-page child control, which is the same reason the fixes in `AUDIT-222`'s run were not deferred
until the flip.

**That sentence was too broad when first written, and this run's review round 2 proved it.** One of
the six — `UX-333`, `useBackgroundReimagine` — is the single open row whose *Reachable by a switch
today?* column reads **Shell only**: Books has no in-page `ChildSelector`, so the flip is what opened
it, and on a legacy book with no `createdFor` a finished reimagine was filed under whoever the header
was on when the paid call returned. **A run that flips the constant owns the rows the flip creates**,
so it is fixed here (BIND, the `UX-327` answer) rather than deferred. `FIX-232` closes the remaining
five.

### Re-derived 2026-09-12 (UX-396)

`node --import tsx scripts/childSwitchCensus.ts` (same script as `npm run census:child-switch`):

```
source files scanned (non-test, under src/, excluding src/test/): 781
files reading useActiveChild: 73
candidates: 95 (hook arm 42, prop arm 53)
files rendering an in-page <ChildSelector>: 9
feature files referencing setActiveChildId (any in-page child control): 15
census rows: 95
by verdict: {"BIND":8,"HIDE":3,"RESET":17,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":3,"P3":1,"—":91}
census problems: 0
```

The Planner add dialog is bound to its displayed child and day. The shared activity form now resets on a child change; this addresses the form risk recorded in UX-335. Earlier dated counts above remain historical readings.

### Re-derived 2026-09-14 (FEAT-238 / UX-431 — Today's evidence)

`npm run census:child-switch`, pasted:

```
source files scanned (non-test, under src/, excluding src/test/): 795
files reading useActiveChild: 73
candidates: 95 (hook arm 43, prop arm 52)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 95
by verdict: {"BIND":8,"HIDE":3,"RESET":17,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":0,"P3":0,"—":95}
census problems: 0
```

**Five files scanned, and the candidate set did not move.** `FEAT-238` adds
`features/today/TodayEvidenceList.tsx`, `features/today/todayEvidence.ts`,
`components/ArtifactMedia.tsx`, `core/utils/clockTime.ts` and `core/utils/artifactMedia.ts`, and
**none of them is a candidate** — by the heuristic and, more usefully, in fact. The pure modules hold
no React state and write nothing; the two components are presentational, hold no `useState`, take no
`childId`, subscribe to nothing and render no control that changes anything. There is no draft to
re-target, so a switch has nothing to do to them.

**So no row was added, and that is the correct outcome rather than an omission.** The registry holds
one row per *derived candidate*, and `childSwitchSurfaces.invariant.test.ts` fails on a row naming a
file that is not one — so writing a SAFE row for a non-candidate would have broken the guard in the
name of satisfying it. The honest statement of the same fact is this paragraph: the section is a
**read with no draft**, its child scope is the one `TodayPage` and `KidTodayView` already declare, and
the `TodayPage` row above (RESET, keyed on `childId|date`) is what re-keys the artifact read that
feeds it. The one thing `FEAT-238` changed on that rail is that a **failed** artifact read now clears
the list as well as flagging it, so records belonging to the previous child or the previous day can
no longer be rendered under a sentence about this one.

### Read/display handoff, 2026-09-15 (FIX-238 / UX-367)

Parent Today's evidence now uses `useTodayArtifacts`: **HIDE** on a family/child/day
change, with a new visit identity even when returning to the same scope. Loaded rows
are hidden during render; save callbacks retain the originating visit and filter
the row's own child/day. This matters for family changes because artifacts carry no
`familyId`. A subsequent read retrieves work saved while another scope was on screen.
The hook writes no records and holds no editable draft, so it adds no registry candidate;
the existing TodayPage editor verdict remains in force. `UnifiedCaptureCard`'s explicit
Child dropdown and all persistence stay unchanged.

`npm run census:child-switch` on this change derives `candidates: 95 (hook arm 43,
prop arm 52)`, `census rows: 95`, and `census problems: 0`.

### Re-derived 2026-09-14 (FEAT-237 / UX-425 — one place to choose the child)

`npm run census:child-switch`, pasted:

```
source files scanned (non-test, under src/, excluding src/test/): 790
files reading useActiveChild: 73
candidates: 95 (hook arm 43, prop arm 52)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 95
by verdict: {"BIND":8,"HIDE":3,"RESET":17,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":0,"P3":0,"—":95}
census problems: 0
```

Owner, 2026-09-13, from the first post-deploy test: *"There are now as many as four locations to
choose a child. I like the chip drop-down in the header as the primary source; remove the others.
Keep the actual profile change between parent and child."* That reverses the 2026-09-09 *"the in-page
selectors stay"* recorded in §7 — deliberately, and by the person who made it, after living with the
switcher `FIX-231` turned on.

**Two counts moved and the candidate set did not.** `files rendering an in-page <ChildSelector>` went
**9 → 0** (the component is deleted) and `setActiveChildId` in feature files **15 → 3**. `candidates`
held at 95 and `census rows` fell 96 → 95, which is the one deleted row: `ChildSelector.tsx` itself,
whose SAFE row now has no file. Every remaining surface is unchanged in what it holds and what it
writes — only the *Reachable by a switch today?* column moved, from *Selector (its own
`ChildSelector`)* to **Shell only**, on the nine pages that had one. **That is a narrowing of reach,
not a widening**, which is why no verdict or severity changed: a surface reachable by two routes is
now reachable by one, and the class this registry bounds is unaffected.

**Three surfaces were pickers without being `ChildSelector`s, and the sweep's own grep could not see
them** — `ArmorTab` (a `Button` pair), `MyAvatarPage` (a themed `Box` row, which also keyed its
styling on a literal `child.name === 'lincoln'`) and `AvatarAdminTab` (a `Chip` row that is also the
duplicate-mark and per-profile-delete list, so the chips stay and only the `onClick` went). Counting
the component would have left the owner's *"four locations"* an undercount on those screens, so
`src/test/oneChildControl.source.test.ts` states the rule over the **act** — a click that calls
`setActiveChildId` — rather than over the component.

**The three feature files still calling `setActiveChildId` are consequences, not choices**, and are
named in that test so a fourth cannot join them quietly: deleting the avatar profile you were on
falls back to one that exists (`AvatarAdminTab`), opening a monthly book follows to that book's child
(`MonthlyReviewReaderPage`), and resuming a draft follows to the draft's child
(`BookshelfPage`, FEAT-188 `draftOwnership`).

**The two counts now read code rather than raw text.** Each removal above is explained by a comment
that names the control it replaced, and a raw scan counted those three sentences as three surfaces —
the `[ledger-shape]` failure in reverse, a scan satisfied by prose. `stripComments` in
`src/test/childSwitchSources.ts` is shared by the script and the guard so they cannot answer
differently. The **candidate heuristic is untouched**: over-matching there costs a row with a reason,
and narrowing it was not this run's decision to make.

### Re-derived 2026-09-16 (FIX-246 / FIX-247 — stickers and review export)

Pasted from `npm run census:child-switch` on the integrated source. Scanner now
states BIND for captured work and its local For choice; the export remains SAFE
through named row identity, fresh family-scoped reads and a download lifetime guard.
The cleanup editor holds no child identity and is owned by the scanner session.

```
source files scanned (non-test, under src/, excluding src/test/): 803
files reading useActiveChild: 73
candidates: 95 (hook arm 43, prop arm 52)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 95
by verdict: {"BIND":9,"HIDE":3,"RESET":17,"GATE":10,"SAFE":56}
by severity: {"P1":0,"P2":0,"P3":0,"—":95}
census problems: 0
```

### Re-derived 2026-09-25 (FIX-254 / UX-443 — Today's week ribbon)

Pasted from `npm run census:child-switch`. `WeekRibbon.tsx` is **no longer a candidate**: its own
`days` subscription (and the `subscriptionKey` its SAFE row named) is gone, and its reads are
`useWeekHoursInputs`, which re-keys on `familyId|childId|weekKey` during render. It holds no
editable state and writes nothing, so the heuristic — which requires editable state — derives the
same SAFE answer and asks for no row; the row was removed (a volunteered row fails as
`not-a-candidate`) and the verdict is stated in the file's header, the `WeekBySubject` precedent.
Candidates 95 → 94 (prop arm 52 → 51), SAFE 56 → 55; nothing else moved.

```
source files scanned (non-test, under src/, excluding src/test/): 807
files reading useActiveChild: 73
candidates: 94 (hook arm 43, prop arm 51)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 94
by verdict: {"BIND":9,"HIDE":3,"RESET":17,"GATE":10,"SAFE":55}
by severity: {"P1":0,"P2":0,"P3":0,"—":94}
census problems: 0
```

### Re-derived 2026-09-27 (FIX-255 / UX-420 — the weekly review's *Try again*)

Pasted from `npm run census:child-switch`. One new candidate, `WeekRetryControl.tsx` (hook arm
43 → 44): it reads `useActiveChild` for the capability gate and holds a pending/failed phase for
the paid call it makes. **SAFE**, with the lines that make it true in its row — the call carries its
own child and week, and the phase is keyed by them. Candidates 94 → 95, SAFE 55 → 56; nothing else
moved.

```
source files scanned (non-test, under src/, excluding src/test/): 809
files reading useActiveChild: 74
candidates: 95 (hook arm 44, prop arm 51)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 95
by verdict: {"BIND":9,"HIDE":3,"RESET":17,"GATE":10,"SAFE":56}
by severity: {"P1":0,"P2":0,"P3":0,"—":95}
census problems: 0
```

### Not re-derived 2026-10-16 (FEAT-241 — native progress capture)

**The block above is one row behind, and this says so rather than guessing a new one.**
`FEAT-241` adds one candidate, `src/features/progress/native-progress/NativeProgressSection.tsx`
(hook arm — it reads the shell's active child, holds an unconfirmed draft, and hands a `childId` to
its save), classified **RESET** in §5 with the lines that make it true. Its three sibling modules are
**not** candidates and that is checked rather than assumed: the writer and the pure rule module hold
no React state, and the hook performs no Firestore write of its own (asserted by name in
`nativeProgressBoundary.source.test.ts`), so the heuristic derives the same answer.

**`UX-273` re-classifies one existing row and adds none.** `ShellyChatPage.tsx` moves **SAFE → BIND**
with the lines that make it true in §5: it now holds an incoming planner question in its composer,
bound to the family / profile / tab / tab's-child / thread / source-week it was accepted under, and
that binding is re-evaluated inside the Send guard as well as in an effect. The sibling modules are **not** candidates
and that is checked rather than assumed — `composerCustody.ts`, `plannerAskHandoffLines.ts` and
`plannerAskHandoff.ts` hold no React state; `usePlannerAskHandoff.ts` and the shell observer
`useHandoffScopeWatch.ts` declare no `childId` prop and perform no Firestore write (their absence of
writers is asserted by name in `plannerAskHandoff.boundary.source.test.ts`). **The observer is mounted
in `App.tsx` above `AuthGate`, not in `AppShell.tsx`** — it started in the shell, which is INSIDE the
gate, so a logout unmounted the only thing watching for it while the slots themselves live in module
scope and survived into the next session (the acceptance closeout's first blocker: same-account
re-login handed back the previous session's private composer draft). Both files stay underived: the
observer holds two `useRef`s and no React state, reads the child from `activeChildStore` rather than
`useActiveChild` so it costs no Firestore read on the login screen, and clears the two page-session
slots on an account / role / child change or on a resolved identity going away — it reads the scope
and never sets it. The identity it watches is the one the GATE grants
(`handoffScopeIdentity`, shared with its regression so there is one definition): `AuthContext` sets
`familyId = user?.uid ?? null` and an **anonymous** user has a uid while `AuthGate` shuts for it, so
the uid alone would read a closed gate as an open one and an authority downgraded to anonymous as an
unchanged session. A session that ENDS is stronger than a clear: `composerCustody` stamps work with
the sign-in it was typed under and refuses a save carrying one that is over, so the composer's
unmount cleanup — which is what a logout runs — cannot re-fill the slot whatever order the two land
in, and the same rule covers a callback that outlived the route. An ordinary scope change inside one
sign-in still only clears, because her mounted composer must keep being able to save its own work.
`useShellyChatFlows.ts` gains an
opt-in `suppressMountWrites` boolean; it is not a candidate (no `useState`). The closeout's new
`usePlannerAskSource.ts` is **not** a candidate either, and that is checked rather than assumed: it
holds `useState`, but it neither reads `useActiveChild` nor declares a `childId` prop, and it writes
nothing — its whole output is whether a refusal may carry a question. That run also had **no shell authorisation**, so per
`CLAUDE.md`'s derived-numbers rule the qualifier is written instead of the figure: **no row is added
or removed, so `candidates` and `census rows` do not move, while the `SAFE` tally falls by one and
`BIND` rises by one when the command is next run**, and `census problems` should stay 0.

The run that built it had **no shell authorisation**, so `npm run census:child-switch` was not run and
no number here was re-derived. Per `CLAUDE.md`'s derived-numbers rule the qualifier is written instead
of the figure: **one row added, none removed, so `candidates`, `census rows` and the `RESET` tally
each move by one when the command is next run**, and `census problems` should stay 0 because the row
exists. The enforcement does not depend on this prose — the invariant test compares
the derived candidate set against the table, not against these blocks.

### Not re-derived 2026-11-05 (the direct Stonebridge entrance)

**One candidate added: `src/features/avatar/stonebridge/StonebridgePage.tsx`** — the canonical
`/stonebridge` town page, which is the same already-released village the Hero Hub's board shows,
rendered as a page. Hook arm: it reads the shell's active child, holds `useState`, and names `childId`
in argument position where it begins a Library journey. Classified **SAFE** in §5 with the lines that
make it true, on the `StonebridgeMissionCard` reading — the view it holds is stamped
`${familyId}_${childId}` and dropped **during render**, and it is not a writer.

**The last Library phase missed `AppShell.tsx`'s classification and that is not repeated here**: the
page is derived by the existing heuristic exactly as written, and the row below is the factual answer
rather than a narrowing of the rule. Its new siblings are **not** candidates and that is checked
rather than assumed: `forgeFocusHandoff.ts` holds its one request in module memory and exports a route
watch that sets no state (no `useState`, so the first predicate is never met — the identity boundary it
enforces is the shared epoch, not a record of its own); `libraryReturnFlow.ts` is module memory for the
same reason; `villageSurface.ts` is a pure cosmetic lookup with no state, no child and no write; and
`StonebridgeVillage.tsx` — which this slice gives a page presentation — still declares no `childId`
prop and still performs no write, so the heuristic derives the same answer for it as before. No row is
re-classified and none is removed.

The run that built it had **no shell authorisation**, so `npm run census:child-switch` was not run and
no number here was re-derived. Per `CLAUDE.md`'s derived-numbers rule the qualifier is written instead
of the figure: **one row added, none removed, so `candidates`, `census rows` and the `SAFE` tally each
move by one when the command is next run**, and `census problems` should stay 0 because the row
exists.

### Re-derived 2026-11-09 UTC (UX-487 — reader session integrity)

BookReaderPage moves from SAFE to BIND because a contributor book can belong to a
sibling. Its reader session owns record-producing actions, and an unfinished swipe
is discarded when the committed reader question changes. useBook remains SAFE:
its reader-only editing-hours opt-out does not change book ownership or editor saves.

Output from the committed census script on the frozen reader source:

```text
source files scanned (non-test, under src/, excluding src/test/): 889
files reading useActiveChild: 82
candidates: 99 (hook arm 48, prop arm 51)
files rendering an in-page <ChildSelector>: 0
feature files referencing setActiveChildId (any in-page child control): 3
census rows: 99
by verdict: {"BIND":11,"HIDE":3,"RESET":19,"GATE":10,"SAFE":56}
by severity: {"P1":0,"P2":0,"P3":0,"—":99}
census problems: 0
```

### Not re-derived 2026-11-10 (UX-493 — the Square's Mine invitation)

**No row is added, and that is the derived answer rather than a judgement.** The two new files are
checked against the heuristic as written: `StonebridgeMineInvitation.tsx` declares **no `useState`**
(its only retained values are a `useRef` focus marker and a mounted flag), so `classifyCandidate`
returns before either arm is considered, and `mineInvitation.ts` is a pure selector with no state, no
identity and no write. A row for a file the script does not derive is exactly what the invariant test
rejects as `not-a-candidate`, so neither gets one. **§6's named blind spots were checked by hand
instead**, and the scoped-read answer is written into the two rows that DO exist — the town page and
the Knowledge Mine — because that is where the mounting, the gate and the refusal live.

What those two rows now state, and the lines that make them true: the invitation and the arrival
suggestion are mounted under **family, child, profile and the identity epoch**, so a raw same-tick
`A → B → A` — which leaves `${familyId}_${childId}` unchanged — destroys their reads instead of
letting a previous answer authorise the next identity; both are gated on the **answered children list
being this family's** (`childrenFamilyId === familyId`) and on the resolved object **being** the
resolved id, fail-closed; and both activations are refused unless the epoch the render committed with
is still the store's and the live journey is still the generation the control was drawn for — so a
handler retained across a role change starts no session and makes no AI call, and a refused tap leaves
the route and the flow exactly as they were.

No verdict moves: `StonebridgePage` stays **SAFE** and `KnowledgeMinePage` stays **RESET**, for the
reasons already in their cells. The run had no shell authorisation, so
`npm run census:child-switch` was not run and no number here was re-derived; since no row is added or
removed, **`candidates`, `census rows`, every verdict tally and `census problems` are all expected to
be unchanged** when the command is next run.

**`UX-494` added a scoped RECOVERY control to the Mine and kept both verdicts** (2026-11-10). It is
the first control on that page that writes *evidence* — the learner model's concept states and a
parent's queued requests — so it is scoped the way the arrival suggestion is and then checked twice
more: the pending read is skipped while the identity is unsettled and its answer discarded unless the
asking scope is still live, the card is keyed by that scope, the retry carries the scope string it was
rendered under, and the write is refused unless the source's child is **the active child** rather than
a roster member. The held-payload retry in `useQuestSession` is the deliberate exception and says so
in its row: that payload is one run's own and is bound to the family and to its own run instance,
because refusing it on the active child would discard answers a child actually gave. The release
review of PR #1962 moved one line of that exception and no verdict: the retry's *authorisation* is
the scope and epoch its button was rendered under rather than the close's, so a freshly rendered
Retry on a summary that outlived a same-family child change works while a retained one still fails
closed; the saved-source recovery card keeps its active-child restriction unchanged. The same review's
correction adds the one thing a scope key cannot answer — a freshly mounted *sibling child profile* is
current by construction, so the held-payload retry also admits only the `parents` profile or the run's
own child and fails closed for a sibling or no profile. A second correction narrows that `parents`
exception to the payload it was written for: a `final` close is recovered on the summary UX-339 keeps
bound to its owner, whereas a `partial` manual exit's notice is offered on whichever Mine intro the
exit landed on and a child change re-renders that intro under a sibling — so a partial requires **the
active child** to be the held payload's own owner, parents included, the notice is hidden on the
sibling's intro, and it returns when an authorised view comes back to the owning child. The promotion
review of the same PR adds the last piece and still moves no verdict: a settled source status is kept
for the exact attempt that produced it rather than dropped when the rendered scope retires mid-flight,
and *visibility* is derived at render from the current committed family and the authorised viewer — so
a Retry admitted before a child change settles instead of leaving *Saving…* on the bound summary, a
newer run's notice is never overwritten, and an unsettled, wrong-family or unauthorised render is told
nothing at all. The promotion settlement completes that rule without moving a verdict either: every
settled notice — Saving, Saved, Conflict and Failed, on a close as well as on a retry — carries the
original child, family and the generation of the view that owns it, a settlement requires **both** its
exact attempt id and that still-live generation, and visibility requires the generation to match. So a
later run that returns to Intro without replacing the old notice hides it rather than offering a dead
Retry from the retired intro, nothing newer is overwritten and no held payload is discarded; and an
acknowledged *partial* retry asks its own intro — identified by that same generation, which an
`A → B → A` leaves alone — for one more read, while the view flag and the map status stay with the
authorised original view. Both rows are
edited in place for exactly the three things §4 allows — the affected surface verdicts, the scoped
recovery identity, and the evidence for each — and **no row is added or removed**, so the derived
tallies above are still expected to be unchanged.

### Not re-derived 2026-11-17 (LOCAL-BUILD-001 — the first private Build Studio)

**Three rows are added, and which three is the derived answer rather than a judgement.** The new
feature is the files under `src/features/build-studio/` plus `core/types/buildStudio.ts` and two
writers under `src/core/firebase/`. Every one of them is **named** below rather than counted, which
is this document's own rule for a short list, and each was read against the heuristic exactly as
written. Three derive:

- `BuildStudioEditor.tsx` — holds `useState`, declares a `childId: string` prop and names a child id
  in argument position, and is a `.tsx`, so the **prop** arm derives it. **BIND.**
- `BuildStudioPage.tsx` — holds `useState`, reads the shell's active child, and hands `childId:` to a
  call, so the **hook** arm derives it. **GATE.**
- `useBuildStudioOptIn.ts` — holds `useState`, declares `childId: string | null | undefined` and
  calls `setDoc`, so the **prop** arm derives it even though it is a `.ts` file. **GATE.**

The rest derive to nothing, each for a reason the heuristic can state rather than one that has
to be trusted: `arcadeBridge.ts`, `buildStudioAccess.ts`, `buildStudioExport.ts`,
`buildStudioHints.ts`, `buildStudioScope.ts`, `buildStudioStarter.ts`,
`buildStudioPendingStore.ts`, `useBuildStudioDepartureGuard.ts`,
`core/types/buildStudio.ts`, `core/firebase/buildStudioVersionWrites.ts` and
`core/firebase/buildStudioNoteWrites.ts` declare **no `useState`**, so `classifyCandidate` returns
before either arm is considered; `BuildStudioVersionShelf.tsx` and `RequireBuildStudioAccess.tsx`
hold no state either (the shelf is presentational and the guard renders or redirects);
`BuildStudioSettingsSection.tsx` holds state but reads no active child and declares no `childId`
prop — it is handed a whole `Child`, and its one additive prop is `onlyChildId`, which `\bchildId`
cannot match; and `useBuildStudioVersions.ts` holds state and declares the prop but performs **no
Firestore write**, which is the `.ts` prop arm's own requirement. A row for a file the script does
not derive is what the invariant test rejects as `not-a-candidate`, so none of them gets one.

**The C1 repair pass (2026-11-17, same day) moved no verdict and added no row.** Three things in it
touch this rail and each is written into the rows that already exist rather than creating new ones:
the live scope token is now **retired on unmount and on every visit change** (a `RETIRED` sentinel,
set in the same effect's cleanup, so a retired visit's token never reads as live); an unfinished
Save is held in `buildStudioPendingStore` **keyed by family + child + project**, in memory only, so
the exact retry is offered back to its own owner and is invisible to a sibling's editor — which is
BIND carried across a remount rather than a new verdict; and the departure guard is the data
router's `useBlocker`, the `useUnsavedBookGuard` (UX-473) shape, so an in-app exit is held with a
visible Stay / retry / explicit-leave choice instead of being lost to an unmount. The two new files
that implement those hold no `useState` and derive to nothing.

`AppShell.tsx`'s existing row is **unchanged and still correct**: the nav gate this run added is a
read-only subscribe to one settings document, so *"no datastore write"* still holds and the **SAFE**
verdict does not move. What the gate does is refuse to draw the entry on anything but an affirmative
answer, which is the row's own rule about the shell not deciding ownership.

The run had no shell authorisation to execute checks, so `npm run census:child-switch` was **not
run** and no number in the blocks above was re-derived. Per `CLAUDE.md`'s derived-numbers rule the
qualifier is written instead of the figure: **three rows are added and none is removed**, so
`candidates` and `census rows` are each expected to rise by exactly three, the `BIND` tally by one
and the `GATE` tally by two, with `census problems` unchanged at whatever it last reported. The
invariant test is the thing that settles it — it reads the derived candidate set against the table,
not against these blocks.

### Re-derived 2026-12-24 (UX-503 — suggestion refresh)

The scan found 106 candidates across 940 files, with 49 from the hook and 57 from props. Both parent entry points pass a settled learner model to the same control, covered in §5b. The diagnostic panel uses the same in-flight guard.

## 5. The registry

| Surface (file) | Child-scoped state it holds | What it writes, and to which collection | Reachable by a switch today? | Verdict | Severity |
|---|---|---|---|---|---|
| `src/app/AppShell.tsx` | drawer visibility and temporary Library journey readiness observation | no datastore write; expires only module navigation context and advances its identity epoch | Selector (shell child chip), profile and auth gates | **SAFE** — drawer visibility is independent of child identity. Existing scoped child reads feed readiness to `useLibraryReturnReadinessWatch`; failure or a new unsettled read after settlement irreversibly expires the old Library origin and pending departure epoch. Auth/profile changes are observed above gates, raw child transitions notify synchronously, and unrelated route changes end journeys. No child selection or draft/record ownership changes | — |
| `src/components/ChildSwitcherChip.tsx` | a menu anchor element and, since `UX-425`, an add-child dialog flag | nothing itself — a source scan pins that it writes no Firestore document; the dialog it hosts writes `children`, behind a form and a Save | It **is** the switch, and since `UX-425` the ONLY one: the shell's two sites, one per viewport (the drawer passes `showChildChip={false}`). `ContextBar`'s chip and the ten in-page `ChildSelector`s are gone | **SAFE** — the anchor is a DOM node for a menu, the dialog boolean means the same thing whichever child is active (the `ChildSelector` row this replaces said so first), and the chip's whole job is to call `setActiveChildId` | — |
| `src/components/CreativeTimer.tsx` | a picked subject and a save flag around `useCreativeTimer` | delegated — `useCreativeTimer` writes `hours` | Selector (mounted on several pages) | **BIND** — the hook carries `ownerChildId` from `startTimer` (UX-327), and this host already renders `timerOwnerDiffers(state.ownerChildId, activeChildId)` so a running timer names the child its minutes will go to | — |
| `src/components/DebugPanel.tsx` | a minimised flag and a service-worker status string | nothing — it is a read-only diagnostic overlay | Everywhere it is mounted | **SAFE** — it renders `activeChildId` as text and writes nothing anywhere | — |
| `src/core/curriculum/useSkillMap.ts` | the loaded `ChildSkillMap` for the `childId` prop | `childSkillMaps/{childId}` — create-if-missing on read, plus an `updateSkillMap` writer | Selector (via `LearningMap` on Progress) | **GATE** — this row was **wrong**, and Codex round 4 caught it: I checked `updateSkillMap` (which genuinely has no caller) and missed `updateNodeStatus`, which `LearningMap` calls. `skillMap` was not cleared on a `childId` change, and a rejected `getDoc` escaped the load's only `catch` while `finally` still cleared `isLoading` — so the next status edit spread `...skillMap?.skills` into a `setDoc` on the **new** child's document. Now: the map is dropped **during render** on a target change, an outer `catch` records `loadFailed`, and `updateNodeStatus` refuses unless `skillMapIsEditable` — the shared `core/hooks/childScopedGate` rule, one definition with `useDailyPlan`. Fixed by FIX-223 (UX-344) | — |
| `src/core/hooks/useActivityConfigs.ts` | the child's `ActivityConfig[]` | `activityConfigs` — `updateDoc`/`deleteDoc` by document id; the seeder is keyed on `childId` | Selector (Curriculum, Planner, Today) | **SAFE** — every write addresses a document **by its own id**, so a stale row edits the document it names and never the live child | — |
| `src/core/hooks/useCertificateProgress.ts` | a computed `CertificatePreview` | `activityConfigs` + `skillSnapshots` via `applyCertUpdate(familyId, childId, …)` | Selector (Curriculum) | **SAFE** — every entry point takes `childId` as an argument; the preview's owner is captured by the caller (`CurriculumTab`'s `certConfirm.childId`), not read live at Confirm | — |
| `src/core/hooks/useCreativeTimer.ts` | a running timer session (start time, subject, note) | `hours` — one entry per stopped session | Selector (several pages) | **BIND** — `ownerChildId` captured at `startTimer`, restored by `resumePersistedTimer`, resolved through `creativeTimerOwner.ts` (UX-327) | — |
| `src/core/hooks/useScan.ts` | `scanResult` / `error` for the last scan | `scans` — one record per scan | Selector (Curriculum, Today) | **SAFE** — `scan(file, familyId, childId)` takes its child as an argument and writes the record it just built; no draft is held between the call and the write | — |
| `src/core/hooks/useTranscription.ts` | the last transcript result | `children/{childId}/transcriptionEvents` | Selector (several) | **BIND** — `lastChildIdRef` is stamped inside `transcribe()` and `updateFinalText` resolves the document through it, never through the current props | — |
| `src/features/avatar/AvatarPhotoUpload.tsx` | a staged photo preview awaiting "extract features" | `avatarProfiles/{childId}` + one paid `extractFeatures` call against the art quota | Selector (Hero Hub's own child chips) | **RESET** — the staged photo survived the switch while `handlePhotoTransform` read the live `childId` prop, so one boy's face seeded his brother's `characterFeatures` and spent his art quota doing it. The preview is now dropped during render through `avatarChildSwitch.stagedPhotoSwitchNotice`, and the notice says the budget was **not** spent — the one fact the screen cannot show. A transform already in flight needed no rule: it is a `useCallback` over `[familyId, childId, …]`, so it carries its child in its own closure. Fixed by FIX-232 (UX-331) | — |
| `src/features/avatar/MyAvatarPage.tsx` | tuner state (`localProportions`, `heroAnimationTuning`, `armorDebugValues`) and a captured `screenshotData` | `avatarProfiles`, `dailyArmorSessions`, `artifacts`, `xpLedger` (via `addXpEvent`) | Selector (its own child chips, line 1361) | **RESET** — `screenshotData` was the half that crossed a rail: `saveToPortfolio` stamps an `artifacts` document with the live `childId` and the live child's **name** while the PNG is the previous boy's character. Cleared during render with the tuner and the two debug overlays; `localProportions` is left to the profile listener, which already re-seeds it, because a second writer there would race the first. `xpLedger` is untouched — `addXpEvent` is still the same event, the same **5** and the same dedup key, pinned with a positive control (`DOC-25`). Fixed by FIX-232 (UX-332) | — |
| `src/features/avatar/stonebridge/StonebridgeMissionCard.tsx` | the open village board, and through it the open location visit and the replaying thank-you | nothing — every write belongs to `useStonebridgeProgress` | Selector (Hero Hub) | **SAFE** — it now holds a child-scoped view (`AV-02` gave the board visits, a replay and two destinations), but it holds nothing ACROSS a switch: the view is stamped `${familyId}_${childId}` and dropped **during render** on a change, so the board, the open location and the replaying thank-you all close in the same frame, a destination tap from the view that was replaced is refused rather than performed for the brother now on screen, and coming back opens a board with nothing already open on it. It still performs no write, and nothing earned is lost — there is no draft to mourn, only a view, so there is nothing to announce | — |
| `src/features/avatar/stonebridge/StonebridgePage.tsx` | the focus a waiting Library return asks for, and which journey generation it answered (`town`); and, since UX-493, which of its two returns is pending — a location tile or the Square invitation | nothing — every write belongs to `useStonebridgeProgress`, which this page calls once and does not change | Selector (shell child chip), from the nav's Stonebridge entry | **SAFE** — it holds a child-scoped view and holds nothing ACROSS a switch: `town` is stamped `${familyId}_${childId}` and dropped **during render**, so a pending return focus, the open location visit and the replaying thank-you all go in the same frame, and a Books or armor door tapped in the view that was replaced is refused on arrival rather than performed for the brother now on screen (the epoch check in `StonebridgeVillage`). It reads the selected child and never sets one, and nothing earned is lost — there is no draft to mourn, only a view, so there is nothing to announce. UX-493's Square invitation adds no state to it: that surface is mounted under family, child, profile AND the identity epoch so its two reads are destroyed by any movement rather than carried, it is offered only while the answered children list is THIS family's and resolves the selected id, and the trip it creates is refused by the store unless the epoch the tap committed with is still live — a refused tap changes neither the route nor the flow | — |
| `src/features/books/BookEditorPage.tsx` | the open book's pages, images and finish-dialog draft | `books/{bookId}`, `stickerLibrary` | Shell only (Books has no selector) | **SAFE** — every write is scoped to the **book** being edited, which carries its own `childId`; the one `stickerLibrary` write is family-scoped | — |
| `src/features/books/BookGenerateChat.tsx` | chat composer text | delegated to `useBookGenerateChat` | Shell only | **SAFE** — `useBookGenerateChat` persists a draft book as soon as a story exists and every later save keeps that stored `childId`; before that there is no document to mis-file | — |
| `src/features/books/BookReaderPage.tsx` | the running reading session — its reader, its clock, the pages and words it has seen, its completion and its Story Call audience | `hours` + `artifacts` + `sightWordProgress`, plus the `BOOK_READ` XP and diamond awards, all stamped with the SESSION's reader | Shell only | **BIND** — the earlier SAFE row is withdrawn: `book.childId` was never the whole reader contract, because a child's shelf unions the Together/contributor books a SIBLING owns, so Lincoln reading London's book had his minutes, XP, diamonds and Share `childId` filed under London while the artifact's own words said Lincoln. Bound now in three places, because one was not enough. **Ownership**: a session per COMMITTED scope — family, document and reader (`readerSession.ts`) — on the `UX-327` / `useCreativeTimer.ownerChildId` reading. **Boundary**: the RAW question (family, route book, raw profile + selected child) is knowable before anything resolves, so a committed move ENDS the running session there and finalises it against its own snapshot, while the replacement stays PENDING and writes nothing — an unresolved or FAILED child read is a refusal, never the book owner's id, and a document is not this question's until it is proven to have loaded for it (a matching book id cannot prove that across a family move, which is how one household's title reached another's hours). **Dispatch**: an incarnation counter does not fence a retained handler, so every record-producing control — the page dots, the swipe, the audience chips, the word taps — carries the session it was rendered under and is refused at the TAP against a live session held in a LAYOUT effect, which is `useBookshelf`'s rule: between a commit's teardowns and its setups there is no live session, so a control already on screen cannot borrow the authority of the one that just left. A parent profile keeps the legacy book-owner record and label and is deliberately not gated on the child list (FEAT-95's participant question stays deferred). BIND rather than RESET because nothing here is a draft: there is no unsaved work to re-seed and nothing to announce before a tap | — |
| `src/features/books/BookshelfPage.tsx` | shelf filters, a new-book title and cover style, a resume target | `books` via `createBook` / `deleteBook` | Shell only, plus its own draft-resume switch | **SAFE** — the new-book dialog's `createBook` runs from its own submit with the child read at that moment, and a resume routes through `planDraftResume`, which switches the header to the draft's child **before** the chat mounts (FEAT-188). Filters reach no write | — |
| `src/features/books/CreateSightWordBook.tsx` | a generated story held only in local state | `books` — the published book | Shell only | **BIND** — `draftChild` captured when the story is generated; both write paths save to it, with `difficulty` riding along, and `inFlightDraftNotice` says so above the buttons (UX-324 round 1) | — |
| `src/features/books/DrawingGroupCard.tsx` | rename / delete / re-style draft for a sticker group | `stickerLibrary` — partial updates by document id | Shell only | **SAFE** — stickers are family-scoped and every write addresses a sticker by its own id | — |
| `src/features/books/MakeStickerDialog.tsx` | a generated sticker awaiting save | `stickerLibrary` — `childId: null` by construction | Shell only | **SAFE** — the write stamps `childId: null`; a sticker belongs to the family, so there is no child to mis-target | — |
| `src/features/books/SightWordDashboard.tsx` | one selected word | `sightWordProgress` via `confirmMastery` | Shell only | **SAFE** — `confirmMastery` is `useSightWordProgress`'s writer, which rebuilds the document id from the `childId` it currently holds; the selected word is a word, not a child-scoped draft | — |
| `src/features/books/SketchScanner.tsx` | a captured sketch, cleanup marks and its cleaned/fancy versions | `stickerLibrary` — `childId: null` by construction | Shell only | **BIND** — capture retains the selected ID or requested locked profile while missing metadata resolves from existing child records; later header switches cannot supply another child's defaults. Explicit label/For edits win. First Save/Fancy finalizes displayed defaults even if still unresolved; save snapshots family/group/profile before awaits and blocks dismissal while pending. Close, retake and family replacement invalidate late preparation. Adjust cleanup locks after the single cleaned anchor is saved (FIX-246). | — |
| `src/features/books/useBackgroundReimagine.ts` | a running reimagine job and its result | `stickerLibrary` + `artifacts`, stamped with the job's own `ownerChildId` | Shell only | **BIND** — `ReimagineJob.ownerChildId` / `ownerChildName` are captured at `startReimagine` and both auto-saves resolve through them, so a paid picture is filed under the child it was started for however the header moves. BIND rather than the RESET first prescribed here, on the `useCreativeTimer` reading (`UX-327`): the work is done and was paid for, so the WRITE is bound rather than the result discarded. Fixed by FIX-231 | — |
| `src/features/books/useBook.ts` | the open book, save state, and whether this host emits editing hours | `books`, `hours`, `artifacts` | Shell only | **SAFE** — every write reads `book.childId` from the loaded document; `useBookshelf`'s `createBook` takes the `childId` it was called with. Still SAFE after the reader repair, and for a reason: `suppressEditingHours` is captured at MOUNT, so it is a property of the HOST rather than of a render and no child change can reach it; the `books.totalMinutes` + `updatedAt` merge it keeps in BOTH modes is the book's own cumulative figure and stays book-owned (it is not reader-attributed and not week-scoped); and the single thing a reader opts out of is the `(page editing)` hours claim there is no editing behind | — |
| `src/features/books/useBookGenerateChat.ts` | chat history, current story, level stretch, theme | `books/{bookId}` | Shell only | **SAFE** — a draft book is persisted as soon as a story exists and `bookId` pins every later write; the resume path reads the document's `childId` (FEAT-188) | — |
| `src/features/books/useSightWordProgress.ts` | the child's word progress map | `sightWordProgress/{childId}_{word}` | Selector (Books, Progress) | **SAFE** — the document id is built from the `childId` the hook was called with at the moment of the write, and the map is re-read on a prop change | — |
| `src/features/build-studio/BlockMuncherAskCard.tsx` | one owner's Ask draft words, the write/review step, the sent confirmation and the owner's lookup answer (`familyId` and `childId` props) | nothing itself — the owner-scoped Ask actions write that owner's request; the tablet's kept draft is stored and read under the same owner | profile change through the shell (it is mounted under the access-gated Build Studio page) | **GATE** — the card is keyed by family and child, so a different owner remounts with no edits, step or sent state carried. Persistence and writes are owner-scoped: the kept draft is read and stored by owner and every action takes that owner. A late answer is guarded: it lands on the owner it was asked for, never on the card now on screen. With no local draft, an unsettled first lookup renders no empty form, and a failed lookup is not an empty answer, so nothing can be drafted or sent until the owner's lookup has settled | — |
| `src/features/build-studio/BuildStudioChildEntry.tsx` | the initial saved version choice and an unfinished-work notice | nothing — the mounted editor owns writes | profile change through the shell | **GATE** — the access-gated page keys this entry by family and child; only the current settled child and project read can offer a version. The inspected row is rechecked at selection and then frozen for that mount. Exact-owner pending work takes priority. | — |
| `src/features/build-studio/BuildStudioEditor.tsx` | a whole editing visit: the imported project, the editor-dirty mark, a pending Save payload, the last saved version, the hint rung and a draft reflection | `buildStudioVersions` (through `buildStudioVersionWrites`) and one `artifacts` Note (through `buildStudioNoteWrites`) | Shell only — a child profile cannot change child, so the crossing is a profile change | **BIND** — `childId` is a PROP, never the live active child: the `BuildStudioScope` captured at mount travels on the pending payload and the write reads `attempt.scope.childId` after every await, so a save that lands late lands on its own owner's shelf. The scope includes a fresh `visitId`, which is what makes a same-child `A → B → A` a different scope rather than the same one, and the bridge re-reads `isScopeLive()` at callback time so a late editor reply is refused instead of applied. A completed write whose scope has retired is reported through `onOutOfScopeSave` rather than dropped, and unsaved EDITOR work that cannot cross is named before the tap (the reopen confirm) and in the page's notice after a profile change | — |
| `src/features/build-studio/BuildStudioPage.tsx` | only the out-of-scope save notice; it mounts the editor and holds no game state itself | nothing itself — every save is the editor's, through its own captured scope; the child's half also mounts the render-nothing `BuildStudioAutoCredit` worker, keyed by family and child and handed only the settled access verdict's ids (it works that child's pending credit jobs, never another's) | Shell (the header chip reaches it for a parent) and a profile change | **GATE** — the page is not editable at all until `resolveBuildStudioAccess` returns an affirmative verdict: an unsettled read renders a spinner, a FAILED read is `Closed` rather than an empty answer, and a children list from another family or a child id that resolves to no child is refused. The editor is keyed by family and child so it can never be reused across identities, and a versions read that is still about the previous child is passed as `Loading` rather than rendered under this child's heading | — |
| `src/features/build-studio/useBuildStudioOptIn.ts` | the opt-in read for one child, plus the parent control's saving and error flags | `settings/buildStudio_{childId}` — a parent's confirmed enable, one document, create-or-replace | Settings (the parent lists every child) and the shell's own nav gate | **GATE** — the read is keyed on `familyId\u0000childId` and returns `Loading` the instant either changes, so a previous child's `enabled: true` cannot authorise the next one for a frame; a rejected read answers `Failed`, which the access rule treats as closed and the UI says is unreadable rather than off; a document whose own `childId` disagrees with the path it was read from counts as not enabled; and `setBuildStudioOptIn` takes its child explicitly rather than reading one | — |
| `src/features/business/GoalBuilder.tsx` | a dirty milestone stack the parent is editing | `businessGoals/{childId}` | Shell only (Business has no selector) | **RESET** — a child change wins over `dirty`: re-seed, clear `dirty` (which disables Save), and say the unsaved changes weren't kept (UX-324 rounds 3–4) | — |
| `src/features/business/KitBuilderForm.tsx` | a typed kit roster — vault, hero, defenders, invaders, verbatim | `kitRosters` — one new roster per save | Shell only | **BIND**, quota included — `boundChildId` captured at mount, the save stamps it, and the form says *"This kit will be saved for …"* first; `KitBuilderSection` now reads `useArtQuota` from the **roster's** owner, since art generated onto one boy's kit was spending his brother's weekly allowance (Codex round 3). Fixed here (UX-329) | — |
| `src/features/business/SaleEntryForm.tsx` | a picked preset, an amount, a date, a note | `businessLog` via `onLogSale`, which feeds the goal thermometer | Shell only | **RESET** — a pending sale is an intent; the form clears, the Log button goes dead, and the notice names whose sale was dropped — including when the only thing changed was the **date**, which the reset also puts back (Codex round 2). Fixed here (UX-329) | — |
| `src/features/business/useArtQuota.ts` | this week's count for one child | `artQuota/{childId}-wk-{weekStart}` | Selector (several) | **SAFE** — the document id is recomputed from the current `childId` on every render and the `increment(1)` write goes to that id; a stale count is re-read, never written | — |
| `src/features/business/useBusinessGoal.ts` | the loaded milestone stack | `businessGoals/{childId}` | Shell only | **GATE** — milestones are cleared before the new subscription opens, and a **failed** read renders a non-editable line rather than an empty stack (UX-324 rounds 4–5) | — |
| `src/features/business/useBusinessLog.ts` | the family's sale entries | `businessLog` — append via `addDoc`, edits by document id | Shell only | **SAFE** — `addSale` writes `sale.childId` from its argument (the caller's bound value) and every mutation addresses an entry by its own id | — |
| `src/features/business/useKitRosters.ts` | the child's rosters, a `trackedChild` marker | `kitRosters` — `addDoc` with the caller's body, `updateDoc` by id | Shell only | **SAFE** — `createRoster` writes `roster.childId` verbatim from the form's bound value; `trackedChild` already resets `loading` on a child change so a stale list is never presented as settled | — |
| `src/features/dad-lab/LabReportForm.tsx` | a whole lab report draft, per-child role text, beats | `dadLabReports`, `artifacts` | Shell only (Dad Lab has no selector) | **SAFE** — Dad Lab is whole-family (DATA-04): the report carries no `childId`, role text is keyed by **every** child in `children`, and each artifact is stamped from the child the row belongs to, never the active one | — |
| `src/features/evaluate/EvaluateChatPage.tsx` | a live evaluation visit — the composer text, the transcript, findings, recommendations, the complete/apply receipt, the pattern analysis, both confirm dialogs, the history list and the session timer | `evaluationSessions`, `skillSnapshots`, `childSkillMaps`, `learnerModels`, `hours`, plus the `EVALUATION_COMPLETE` XP and diamond awards | Shell only — its own `ChildSelector` went with `UX-425` | **GATE** + **RESET** — the earlier GATE row is withdrawn, and for a reason worth keeping: `initializing` was set inside an **async effect body**, after the new child's first render, and nothing bound an AI turn to the visit that asked for it. Holding Lincoln's Start reply — or an ordinary Send — switching to London, letting London's sessions land and then releasing the old completion published Lincoln's finding under London's name; the session record itself stayed under Lincoln (that closure held its own id), but an **Apply** tapped afterwards read the live child and wrote Lincoln's retained findings to **London's** `skillSnapshots` and learner model, stamped with a London-shaped fallback source id. Repaired (`UX-491`) as two committed boundaries. **Visit**: `EvaluateVisit` is handed a **settled** family, child, domain and parent role (`/evaluate` is outside `RequireParent`, so the role is part of the identity — the `usePlannerAskSource` reading) and is **keyed** by them, so a committed change ends the visit and RESETs every editable thing in the same commit; nothing can retarget, because the family, child and domain a closure sees are its own instance's props, the same child id in another family is another visit, and `A → B → A` is a third. **Draft**: `EvaluateDraft` is keyed inside the visit, so Clear & Restart mounts a new draft owning its own `useAI` (a cleared draft's pending turn can no longer disable the fresh Start or raise its error in it), its own admission slots and its own timer — and because the read stays on the visit, the restart neither re-reads nor re-resumes the draft just cleared, while the same-scope history list survives it. GATE covers the rest: the body is not editable until the scope resolves, the **shared** children list must prove it belongs to this family before anything names a child or issues an evaluation query (`BookReaderPage`'s provenance check — after an auth change the old family's list can arrive with `isLoading` already false), a **failed** children or history read is a recoverable `ErrorState` with a retry, and a settled same-family family with no child is an `EmptyState` rather than an endless spinner (`useBusinessGoal`'s round-5 rule). `draftLiveRef` / `visitLiveRef` are set in LAYOUT effects, so a retained control is refused at the **tap** as well as after each await. A write or Apply **already admitted** finishes against the destination, source id and contents captured BEFORE its first await — including the learner-model evidence ref, which is now resolved at admission from the draft's **most recently admitted** source-save target, then the saved id, then that day's id — rather than re-derived after the snapshot I/O (which made an Apply admitted at 23:59:55 stamp the next day's id) and rather than led by the saved id (which, when an earlier save resolves while a later turn's is still in flight, names the empty in-progress document instead of the completed source the applied findings came from); award eligibility and dedup keys still read the successfully **saved** id exactly as before. Late UI feedback from such a write is dropped, a completion with nothing admitted is discarded whole (no message, finding, evaluation record, hours, analysis or applied write), and an old completion can no longer stop a new draft's timer (`UX-327`'s rule one surface over). No stored shape, evaluated date, day-based id generation, dedup string, timer amount or mapping/learning semantics changed; same-day overwrite and a failed source save stay filed follow-ups | — |
| `src/features/evaluate/MasteryCheckoffPanel.tsx` | a `saving` flag and a note | `skillSnapshots` via `commitMasteryRollup(familyId, childId, …)` | Selector (Skill Snapshot) | **SAFE** — its host nulls `snapshot` on a child change and gates the whole editable tree behind it, so this panel unmounts and remounts with the new child's data | — |
| `src/features/evaluation/SkillSnapshotPage.tsx` | the loaded `SkillSnapshot` and open section IDs | `skillSnapshots/{activeChildId}` | Shell only — its own `ChildSelector` went with `UX-425` | **GATE** — `snapshotChildId` is compared during render and `snapshot` is nulled on a change; the open section IDs reset, the page renders *"Loading skill snapshot…"*, and every editor below it is unmounted. Collapsing a section for the same child only hides it and preserves drafts | — |
| `src/features/evaluation/WorkingLevelsSection.tsx` | an open level editor — level, evidence note | `skillSnapshots/{childId}.workingLevels` | Selector (Skill Snapshot) | **SAFE** — unreachable across a switch: its host's `{!snapshot ? … : …}` gate unmounts this section on the child change and remounts it with fresh state | — |
| `src/features/foundations-review/FoundationsReviewLauncher.tsx` | which session is open (`{childId, childName, domain}`) | nothing — it opens `FoundationsReviewSession` | Selector (Foundations tab) | **SAFE** — the open session carries the `childId` it was launched with in its own state object, so the session below it is already bound | — |
| `src/features/foundations-review/FoundationsReviewSession.tsx` | a message draft, staged uploads | delegated to `useFoundationsReview` | Selector (Foundations tab) | **SAFE** — the session is mounted with an explicit `childId` from the launcher's state, not from the header | — |
| `src/features/foundations-review/useFoundationsReview.ts` | the review transcript, pending actions | `learnerReviewSessions/{childId}_{domain}`, `learnerModels/{childId}` | Selector (Foundations tab) | **SAFE** — `applyAction` refuses outright when `action.childId !== childId`, so a card built for one child cannot be confirmed against another | — |
| `src/features/monthly-review/DiagnosticPanel.tsx` | an audit result | nothing — a callable read | Shell only | **SAFE** — every call is keyed on `review.childId`, the document's own field | — |
| `src/features/monthly-review/GenerateNowDialog.tsx` | a picked child and month | `monthlyReviews` via the generate callable | Shell only | **SAFE** — the child is the dialog's **own** `useState` picker, seeded once from `defaultChildId` and thereafter set only by the person; the header does not reach it | — |
| `src/features/monthly-review/KidBooksAboutMePage.tsx` | the child's published review books | nothing — a read-only query | No — kid-facing page | **GATE** — `lastChildId` is compared during render and the list is emptied with `loading` set back to true, so one child's books are never shown under another's name | — |
| `src/features/monthly-review/MonthlyBooksTab.tsx` | a generate-dialog flag; the list follows the active child | delegated to `GenerateNowDialog` | Selector (Review) | **SAFE** — the list uses the Review shell’s live child data, including additions; the modal generation dialog receives only the selected child and refreshes its default when opened | — |
| `src/features/monthly-review/MonthlyReviewReader.tsx` | reader mode, page index, publish dialog | `monthlyReviews` via publish/unpublish callables | Shell only | **SAFE** — publish targets `review.childId` and `review.month` from the loaded document | — |
| `src/features/planner-chat/PlannerChatPage.tsx` | a whole draft week, the chat transcript, day types, add-item target | `days`, `weeks`, `plannerConversations`, `dailyPlans`, `lessonCards`, `artifacts` | Shell only — its own `ChildSelector` went with `UX-425` | **RESET** — `conversationDocId` is keyed on `(weekStart, childId)` and the subscribe effect clears `messages` / `currentDraft` / `dayTypes` / `applied` / `setupComplete` before resubscribing (FEAT-112's clear covers the child too); the new add dialog is keyed and gated by family/child/week/day, scope changes close it with a notice, and a generation guard suppresses late local completion. `UX-273`'s Ask AI hand-off is **bound to the transcript, not to the header**: `askHandoffSource` was derived from the live `activeChildId` and `weekRange`, which describes the HEADER and not `messages` — a child or week change during the `await` of a free-form reply installs the old refusal under the new labels, and the receiver cannot see it because every field it re-checks agrees with itself. `usePlannerAskSource.ts` now holds the scope the transcript was READ or REQUESTED under (family, child, week, the **parent role** — `/planner/chat` sits outside `RequireParent` and the profile menu switches in place, so leaving the role and returning must also end the visit — and a per-visit **epoch**, so A → B → A is a third scope and not the first coming round again); the conversation listener stamps the scope it subscribed under and ignores a callback after teardown, every awaited reply stamps the scope its request was made under, and the button is offered only while that stamp matches the live scope — at render AND again at the tap, since the staging happens on the click. Unproven ownership falls back to UX-269's plain navigation; nothing about what the planner writes or shows changed | — |
| `src/features/planner/TeachHelperDialog.tsx` | a loaded snapshot + lesson card for one item | `lessonCards` | Selector (Today) | **SAFE** — `lessonCardKey` is `${childId}:${item.id}:${item.lessonCardId}` and every load and write is guarded on it, so a stale card cannot be saved under a new child | — |
| `src/features/planner-chat/PlannerAddItemDialog.tsx` | selected Curriculum item, new resource form, pending add | `activityConfigs` and `days` through central writers | Selector (Planner host) | **BIND** — the host keys and gates the dialog by family/child/week/day; confirmed saves capture that identity, an unmounted dialog ignores late completion, and loading/error states gate selection | — |
| `src/features/progress/AddActivityDialog.tsx` | a typed new activity and pending save | `activityConfigs` — a new row via `onAdd` | Selector (Curriculum, Planner) | **RESET** — the form did not reset on a `childId` change and `handleAdd` stamps the live prop, so a workbook typed out for one boy was created on his brother's curriculum, where it then plans every day. **Two runs fixed this independently and the merge kept the better half of each** (PR #1840 and `FIX-232`): the reset is `AddActivityForm` **keyed by `childId`**, so every field clears by construction and a field added later cannot be forgotten — stronger than any list of setters — while an already-started save retains its original props and the unmounted form cannot close its successor. The **notice** is the question a remount cannot answer, *was there anything to lose?*, so the form reports its own dirtiness to the wrapper (the only thing outliving the remount) and `addActivityOwnership.ts` owns both halves: an emptiness rule reading **every one of the nine fields**, asserted to be all nine so a tenth fails the test rather than being silently discarded (the `UX-336` `DEFAULT_AWARD_TYPE` trap), and a sentence that names both boys. An untouched dialog raises nothing — a notice on every switch is one nobody reads by the time it matters. Fixed by FIX-232 (UX-335) | — |
| `src/features/progress/ArmorTab.tsx` | a typed XP award — amount, reason, type | `xpLedger` via `addXpEvent`, plus armor unlocks | Selector (its own child chips) | **RESET** — the award form survived the switch and `doAward` reads the live `childId`. `formChildId` is now compared during render, the draft is cleared through `armorAwardOwnership.ts`, the **Correction** confirm dialog is closed with it (its own button calls `doAward` directly), and an `Alert` names both boys. It **prevents** a write rather than changing one, so no `xpLedger` write path changed — `DOC-25` attribution-only, all four terms in PR #1823. Fixed by FIX-223 (UX-336) | — |
| `src/features/progress/CertificateScanSection.tsx` | a scanned certificate result awaiting Confirm, plus its preview | `activityConfigs` + `skillSnapshots` via `applyUpdate(familyId, activeChildId, pendingResult)` | Selector (inside `CurriculumTab` since UX-326) | **RESET** — `scanChildId` is compared during render; the pending result and preview are dropped and the parent is told to scan again, **and a run token discards a scan that completes after the change** (Codex round 3: `useScan` sets its result unconditionally, so an in-flight scan repopulated after the switch and reached `syncScanToConfig` with the new child's id — `WorkshopPage`'s round-4 defect on another surface). Fixed here (UX-329) — it **prevents** a write rather than changing one, so the `skillSnapshots` lane is untouched | — |
| `src/features/progress/CurriculumTab.tsx` | staged scan pages, a strand-session draft, a certificate confirm | `activityConfigs`, `scans`, `skillSnapshots`, `childSkillMaps`, `artifacts` | Shell only — its own `ChildSelector` went with `UX-425` | **RESET** — `stagedChildId` is stamped at staging time, a switch drops the batch with one line saying so, the write path guards on it again, and a switch **during** a batch discards the completion (UX-275) | — |
| `src/features/progress/ReadAloudChapterLine.tsx` | a read-only `onSnapshot` of one child's `bookProgress` for a read-aloud row — no editable state | nothing — it calls `onSnapshot` and no write function (FEAT-243 / UX-470), and deliberately not `today/useBookProgress`, whose FUNC-07 repair is an `updateDoc` | Shell only — rendered inside `CurriculumTab` | **SAFE** — its state is stamped `{ key: family\|child\|book }` and the render reads it only when `state.key === key`, so on a switch nothing about the previous boy is shown while the new snapshot is on its way, and there is nothing to lose because nothing is held that a person made | — |
| `src/features/progress/native-progress/NativeProgressSection.tsx` | an unconfirmed observation draft — program, the native number, what it means, the day it was seen, source, note — plus the reviewed entry awaiting Save, the row being corrected, and the draft's own `entryKey` | `nativeProgressObservations` only, through `save({ familyId, childId, entryKey, … })` → `saveNativeProgressObservation` (FEAT-241). Nothing else: no `activityConfigs`, no learner model, no hours, XP or skills — pinned by name in `nativeProgressBoundary.source.test.ts` | Shell only — Curriculum has no in-page selector since `UX-425` | **RESET** — `bound.{familyId, childId}` is compared **during render** and the draft, the reviewed entry, the correction target, the `entryKey` and the previous child's receipt are all dropped, with `childSwitchNotice` naming in words what was cleared and whose it was — on a **child** change inside one family only, since after an account change the name could only come from the household that has just left or from a different boy wearing the same id, so the notice is cleared outright (round 3, P2). RESET rather than BIND because the draft is a number, a date and two choices — seconds to retype, and nothing was paid for; RESET rather than GATE because no part of the write is composed from the read (the entry is typed, the collection is append-only, and a correction's link is re-checked inside the writer's transaction), so an unsettled or failed history disables only the correction buttons it renders. A save already **confirmed** is bound instead — it carries the family, child and draft key it was confirmed under all the way to the document — and a scope **token** (bumped per family\|child visit, not an id comparison, so A → B → A cannot alias) stops its completion writing a receipt or clearing a form that now belongs to the other boy. That token and the family visit/identity pair are advanced in a **layout** effect, so they are in step by the end of the commit that switched rather than after the paint an in-flight promise settles before (round 3, P1), and the account is re-checked after the save `await` ahead of every outcome branch. A bound completion that comes back **unconfirmed** is the one thing kept across the switch (PR-1897 review, P1): the confirmed request — child, program, content, correction link and entry key — is held as a `StrandedSave` and shown in its own named panel outside the form (*"Not confirmed for Lincoln"*, asserting neither absence nor presence, since a lost answer may have followed a commit), with an explicit retry that re-sends exactly it, so the outcome stays visible instead of being discarded with the notice still implying the other record settled it. It touches no draft (a later A → B → A draft included), writes nothing without a tap, and claims nothing until the writer confirms it. A **family** change ends it rather than hiding it: the panel is cleared during render and a completion arriving afterwards is discarded against a captured **family visit token** plus the signed-in family — an equal-id test would pass again on the way back and resurrect it (round 2) — while a child switch inside one family keeps the panel and its retry | — |
| `src/features/progress/program-completion/ProgramCompletionPanel.tsx` | an unconfirmed finished-program draft — the day it was known finished, the asserted source, the optional assistance answer, an optional cited entry, a note — plus the reviewed entry awaiting confirmation, the correction reason being chosen, and two draft keys (one for the confirmation, one for a withdrawal) | `programCompletionEvents`, `programCompletionState` and `learnerModels` (coverage refs only), all through `confirm` / `withdraw` / `applyProjection` with `{ familyId, childId, entryKey }` pinned by the caller → `programCompletionWrites` (FEAT-242). No `activityConfigs`, no `skillSnapshots`, no hours, XP or rewards; it reads `nativeProgressObservations` and never writes them | Shell only — Curriculum has no in-page selector since `UX-425` | **RESET** — `bound.{familyId, childId}` is held as **state** and compared during render (not a ref, which is not part of the commit), and the draft, the reviewed entry, both draft keys, the correction choice and the collapsed-detail toggle are all dropped, with `completionChildSwitchNotice` naming what was cleared on a **child** change inside one family only — an account change clears it and says nothing, for the FEAT-241 reason. Mutation is additionally **gated on an authoritative read**: the state document's own stream must have settled for this family and child without error, so a loading or failed read neither says "nothing recorded" nor permits a confirmation that could duplicate a stored one. A confirmed write is **bound** to the family, child and entry key it was confirmed under, and *every* outcome branch — success, determinate refusal, indeterminate failure — is gated on the hook's `current` flag, which compares the committed **visit generation** as well as the ids so an A → B → A switch cannot show the first visit's answer in the third. An indeterminate confirmation **or withdrawal** is kept as a `StrandedCompletionWrite` holding that immutable request, retried under the **same key** (so a retry is a retry, never a second act), and ended by a family change rather than hidden | — |
| `src/features/progress/DispositionProfile.tsx` | an inline narrative override being typed, the AI `result` | `children/{activeChildId}.dispositionOverrides` | Shell only — its own `ChildSelector` went with `UX-425` | **RESET** — the child-change effect clears `overrides` and `editingKey`, and `handleEditSave` returns early without an `editingKey`, so the cross-child write is unreachable | — |
| `src/features/progress/FoundationsDiagPanel.tsx` | per-child loading / error / model state | `learnerModels` via `bootstrapLearnerModel('reseed')` | Selector (Foundations tab, `?diag=1`) | **SAFE** — every piece of its state is a map **keyed by `childId`** and each action takes the child id of the row whose button was tapped | — |
| `src/features/progress/FoundationsTab.tsx` | a drawer scope captured at open (family, child, the capability the profile had, the exact concept id, a lifetime), a staged decision, and the note being typed | `learnerModels/{the childId captured at open}` via `applyAndWriteReviewAction` | Shell only — its own `ChildSelector` went with `UX-425` | **RESET** — this row was **wrong**: the drawer held a whole concept snapshot, so a committed child change left the previous child's concept and evidence on screen while the staged action was rebuilt from the newly active id, and the write went to the new child. The scope is captured on the tap instead, the concept is re-resolved from the live model by **exact** id on every render (`selectTerrainConcept`), and the drawer renders closed in the same pass the family, the child, `canEdit`, the model or the concept stops matching — then the scope is dropped, the staged choice and note go with it, and `SCOPE_LOST_NOTICE` says so in words with nothing from the older read in it. RESET rather than HIDE because nothing here is persisted under the old child, and rather than GATE because the evidence stays readable for the child it belongs to; the one thing not reset is a save that had already started, which keeps the destination, the receipt and the child name of the lifetime it was confirmed under, and whose outcome is keyed to that lifetime so a stale success or error cannot reach a later drawer. Each opening is a new lifetime (an A → B → A return starts empty), a staged decision carries a fingerprint of the evidence it describes and is cleared with a short review-again line when that evidence moves, and `applyAndWriteReviewAction` re-checks the stored child, the exact concept and that fingerprint inside its transaction on every attempt, refusing without a write | — |
| `src/features/progress/WordWall.tsx` | a selected word, a multi-select set | nothing — it navigates; the write is `useWordWall`'s | Selector (Progress) | **SAFE** — a selection reaches no write on this surface; the navigation carries `childId` explicitly | — |
| `src/features/progress/learning-map/LearningMap.tsx` | a domain tab and a selected node | `childSkillMaps` via `useSkillMap.updateNodeStatus` | Selector (Progress) | **GATE** — this row was **wrong** (Codex round 4). The document *reference* is rebuilt from the live `childId`, which is what I checked; the *payload* was not — `useSkillMap` handed over the previous child's `skills` map, so one child's whole skill map could be written onto the other's document. The hook is now gated, and this host renders `skillMapGateNote` and passes `onUpdateStatus` only while the map is writable, so the drawer shows **no** status buttons rather than buttons that silently do nothing. Fixed by FIX-223 (UX-344) | — |
| `src/features/progress/useWordWall.ts` | the child's word list, a filter | `children/{childId}/wordProgress/{word}` | Selector (Progress) | **SAFE** — the document path is rebuilt from the current `childId` at the moment of the write, and the list is re-read on a prop change | — |
| `src/features/quest/KnowledgeMinePage.tsx` | which domain is open, a resumable session, a refused Resume, and **one saved source whose map update is still pending** (`UX-494`) | `evaluationSessions` — marks a session abandoned or resumed; `learnerModels` via the scoped map retry | Shell only | **RESET** — the resume card held the previous child's session across the switch with both buttons live, and *Start fresh* writes `status: 'abandoned'` onto that document — closing out one boy's unfinished quest because a parent tidied up while looking at his brother. `resumeSession` and `activeDomain` are dropped during render rather than inside the load effect, which also re-runs on `quest.screen` and would blank the card on every return to the intro. No notice: nothing is lost, the session is safe in Firestore and reappears on switching back. Fixed by FIX-232 (UX-338). UX-493's arrival suggestion follows the same rule and adds no state: the village trip is read for this scope only — the answered children list must be THIS family's and must resolve the selected id, with a child profile — its card is mounted under family, child, profile and the identity epoch, and its Start is refused unless the epoch and the live journey generation still agree, so a card held from a journey that has ended starts nothing. **UX-494's recovery notice is RESET on the same rail and is the first control here that WRITES evidence**: the pending-projection read is skipped entirely while the identity is unsettled, its answer is discarded unless the scope that asked for it is still settled, and the card is keyed by that scope plus the source id, so a switch drops it. The retry carries the scope string it was rendered under and is refused unless it is still the live one — which an `A → B → A` fails, because the identity epoch moves even though family and child come back — and the write is refused again unless the source's child **is the active child**, not merely on the roster. A refused Resume is reported in its own notice and starts nothing; the old fallback ran a fresh paid quest in whatever mode the card named. **Both of the resume card's buttons now go through the same guarded transaction**: *Start fresh instead* was a bare `updateDoc(ref, { status: 'abandoned' })` on the card's stale copy, which could close out a run a delayed close had already finalized or one belonging to the child a parent had just switched away from, and both results are scoped after their await. The unsaved-payload card carries its OWN copy rather than the recovery card's *"Your answers are safe"*, which would be false of a payload that never reached Firestore, and it now passes the scope string of the render it was drawn in alongside the epoch, which is what authorises a fresh Retry on a summary that outlived a same-family child change and refuses one retained from before it (release review of PR #1962). Its status line and both save controls are now drawn from the hook's DERIVED notice, so what the page shows follows the live committed family and the authorised viewer — the partial's active-owning-child restriction unchanged — rather than the scope an in-flight attempt was admitted under (promotion review) | — |
| `src/features/quest/useQuestSession.ts` | a **running quest** — questions, answers, findings, fluency state, and (`UX-494`) **one final payload held unsaved** for its retry | `evaluationSessions`, `skillSnapshots`, `hours`, `xpLedger`, `days`, `wordProgress`, `learnerModels` | Shell only | **BIND** — a quest in flight survived a switch and `endSession` wrote every one of those against the live child, while `bankAnswerReward` had already banked diamonds under its owner. The owner is captured at `startQuest` (and restored from the document a resume reopens) and resolved at the **top** of the hook through `questSessionOwner.ts`, so all thirty write sites follow the session rather than the header; the quest screen names whose it is before the last question. **No number changed** — the 5-minute hours bucket, its floor, `XP_PER_DIAMOND` and the 15-XP bonus are pinned by test with a positive control (`DOC-25` attribution-only, all four terms in PR #1823). Fixed by FIX-223 (UX-339). **UX-494 made the bind a frozen OBJECT rather than six refs**: `questRun.ts` holds the family, child, run id, domain, mode and selected plan, captured before the close's first await, with a per-mount `instanceId` because Resume deliberately reuses the saved id and the id alone could not tell two mounts of one source apart. A delayed close finishes under its own identity — its own document, mode, reward keys and a timer reading it froze rather than the newer run's — and may not touch the newer run's screen. **The held payload stays BIND, not RESET**: it is a particular run's own and carries that run's child, so a retry is bound to the family (never to the active child, which would throw away answers because a parent tapped another chip) and to the payload's own `instanceId`, so a control retained across a reset cannot pick up a different one. **Which payload and whether it may be written are two separate questions** (release review of PR #1962): the original run instance and view generation SELECT it, while the write is authorised by the current committed family, a settled view and the scope and epoch the button was RENDERED under — not the old close's, which a same-family child change moves while the summary stays bound to its owner, leaving the Retry on those answers dead even after a switch back. A button retained from before the switch still fails closed, because the scope and epoch it carries are not the live ones, and the captured run is used only for the write itself and the one graph projection that may follow. **The cross-child exception is a BOUND final summary's alone**: a `partial` manual exit's notice has no bound view — it is drawn on whichever Mine intro the exit landed on, which a child change re-renders under a sibling — so a partial retry requires the **active child** to be the held payload's own owner, parents included, and the notice carries that owner so the intro hides it on a sibling and offers it again when an authorised view returns to the owning child. **Every door is bound to the view it was RENDERED in, not to the live refs**: `startQuest` took its child and family from a retained closure while taking the scope from a live ref, so a card rendered for one boy could pass the check and then run for him after the header moved — the scope string contains this render's family and child, so one equality makes the closure provably current, and the claim refuses a stale or duplicate Start before any read, ref write or provider call. `runGenerationRef` doubles as the **view generation**, because two consecutive summaries for the same child share a scope and only that tells them apart; it is what stops an old summary's settled retry relabelling the newer one. **The promotion review splits the settled STATUS from who may see it, and the verdict stays BIND**: gating the settlement on the rendered scope meant a child change during an admitted Retry dropped the result and left the bound summary saying *Saving…* for ever, so the status is now stored for the exact attempt (run instance, owning view generation and attempt id) and a settlement applies only while the notice on screen is still that attempt's — never over a newer run or a different held payload — while WHO may see it is derived at render from the current committed family and the authorised viewer, which is what makes a freshly rendered Retry work across an `A → B → A` and keeps the status out of an unsettled, wrong-family or unauthorised render. The same review moved `retireUnansweredRun` above the doors so a first question (or an initial Fluency passage) held while its own scope retires is retired with it — timers stopped, state cleared, Intro back — and only when its exact instance and generation still own that view, so a held old response leaves a newer run, timer and screen alone | — |
| `src/features/records/BuildStudioCreditedWorkDialog.tsx` | one read of the saved work a credited row names, and a retry counter | nothing — read-only | Shell only (Records, parent) | **SAFE** — the answer is stored with the key `family\|child\|receipt\|attempt` and shown only while that is the key this render wants; the effect retires its own callbacks before anything else, and the dialog is unmounted on close or when its card (keyed by family and child) is, so a late answer for another child or a closed dialog is never drawn (FEAT-246) | — |
| `src/features/records/BuildStudioHoursCard.tsx` | a pending row correction, and the credited row whose saved work is open (there is no credit review or confirm: credit is automatic) | `hours` — a parent's lower/remove correction only, through the guarded writer, only from a Confirm click; the automatic credit itself (`buildStudioCreditReceipts`, `buildStudioCreditDays`, `hours`, and the `buildStudioCreditJobs` queue) is written by the stateless `BuildStudioAutoCredit` worker, mounted here keyed to this family and child | Shell only (Records, parent) | **RESET** — the card is keyed `family\|child`, so every piece of state above is dropped when either changes, and the worker is remounted for the new child (its pass reads only that child's job queue and stops at a job boundary once retired); the page mounts the card only for a parent whose children list, active child and Records read all belong to the current family and range. In-flight corrections carry a token and an alive flag, so an answer arriving after a switch or close is dropped. A settlement for a retired scope never refreshes the new child's Records. No notice: nothing was written for the new child and nothing is lost (FEAT-246) | — |
| `src/features/records/ChapterResponsesTab.tsx` | a pending delete confirmation | `chapterResponses`, `artifacts` — deletes by document id | Selector (Records) | **SAFE** — the confirmation holds the response object itself and both deletes address documents by their own ids | — |
| `src/features/records/DataReviewExportPanel.tsx` | per-child export state | nothing — it builds a file to download | Shell only (Records and diagnostic Progress) | **SAFE** — each button captures its named child's id and chosen scope; a fresh read-only child list is keyed to family, failed reads gate export, and parent/visibility/family unmount invalidates pending downloads. Header active-child changes cannot retarget a row (FIX-247). | — |
| `src/features/records/EvaluationHistoryTab.tsx` | the loaded sessions and a selected one | nothing — read-only history | Selector (Records) | **GATE** — `loadedKey` is `${familyId}:${activeChildId}` and the list is not rendered as this child's until the key matches, so one child's sessions are never shown under another's | — |
| `src/features/records/PortfolioPage.tsx` | a selection of artifacts for export | `artifacts` — one sketch upload | Selector (Records) | **SAFE** — the sketch write runs from the file picker's own change event with no draft held; `selectedIds` drives an export and reaches no write | — |
| `src/features/records/QuickAddHours.tsx` | a picked activity and duration, a session receipt | `hours` — one entry per log | Selector (Records) | **RESET** — `formChildId` is compared during render; the selection and the receipt are cleared, and both the button and the receipt name the live child (UX-328) | — |
| `src/features/records/RecordsPage.tsx` | a typed historical-hours draft — a month and five subject figures, or a month range and a daily rate | `hoursAdjustments` — **one document per subject per month** | Selector (Records) | **RESET** — `hoursFormChildId` is compared during render, the draft is cleared through `historicalHoursOwnership.ts`, Save goes dead, and an `Alert` names both children. Fixed here (UX-329) | — |
| `src/features/settings/AvatarAdminTab.tsx` | typed XP / diamond amounts, a reason, pending regenerations | `avatarProfiles`, `xpLedger`, `dailyArmorSessions`, `children` | Selector (its own child chips) | **RESET** — `ArmorTab`'s shape (`UX-336`) on the admin surface, holding more: two typed amounts, a shared reason, and **two** confirm dialogs whose own buttons call handlers reading the live `activeChildId`. Both are closed with the draft — *Deduct diamonds* names the child in its text, and *Regenerate base character* spends a paid image call — and `feedback` goes too, since a green "Awarded 10 XP" under the new boy's name reads as a receipt for him. It **prevents** a write rather than changing one, so `DOC-25` attribution-only: `addXpEvent`'s arguments, the 200-diamond cap and the positive-amount guard are pinned unchanged with a positive control. Fixed by FIX-232 (UX-341) | — |
| `src/features/settings/DevAdminTab.tsx` | scan results, selected document ids, backfill results | `chapterBooks`, `weeks`, `bookProgress`, plus admin deletes | Shell only (admin-only tab) | **SAFE** — every destructive action addresses documents by the ids it just listed; the one `selectedChildId` use is the chapter-pool generator, which re-reads on each run | — |
| `src/features/settings/SoftProfileSection.tsx` | a typed draft per child — motivators, interests, strengths, birthdate, grade | `children/{childId}` via `updateChildIdentity` / `updateChildSoftProfile` | Shell only (Settings) | **SAFE** — `drafts` is a map **keyed by `childId`** and `save(childId)` takes the id of the row being saved, so it edits every child side by side and never follows an active one | — |
| `src/features/settings/StickerLibraryTab.tsx` | edit / delete / print / make-version drafts, plus the big preview and a game-art session | `stickerLibrary` — partial updates by document id | Shell only | **SAFE** — the library is family-scoped and every write addresses a sticker by its own id; no `childId` is written. Since `FEAT-239` the rows are stored WITH the family they describe and qualified at render, and the preview and game-art target are stored with the identity they were opened under and compared on every render, so a scope change retires them in the same commit rather than one effect later | — |
| `src/features/settings/VoiceInputSection.tsx` | per-child optimistic override map | `children/{childId}.voiceInputEnhanced` | Shell only (Settings) | **SAFE** — the toggle's handler takes the row's own `childId`; it iterates every child rather than reading the active one | — |
| `src/features/shelly-chat/ShellyChatPage.tsx` | the chat transcript, a tab selection, an unsent composer draft — and, since `UX-273`, an incoming planner question held in that composer | delegated to `useShellyChatActions`; the composer itself writes only through `handleSend` | Shell only, **plus the tab** — and the tab is what `handleSend` derives its `childId` from | **BIND** — its own draft is the tab's, but an incoming question is **bound to the identity it was accepted under for its whole unsent life**: `PlannerAskAuthority` stamps family, profile, the tab AND the child that tab maps to, the thread, and the source week, and `evaluatePlannerAskAuthority` is re-run by the invalidation effect **and again inside `guardSend` at click time**, so a Send racing the effect cannot leave under another identity. The first candidate was classified SAFE on the header agreeing, which an independent browser run disproved: Send takes its child from the TAB, so a question accepted for Lincoln was sent on London's tab with the source note still naming Lincoln. A revocation **drops** the authority (never recomputes it, so A→B→A cannot revive it), removes only the question's own text — her attachments are hers and stay — and says where her words still are; editing the question or dismissing the notice changes none of that, and an ambiguous or absent tab→child mapping refuses rather than guessing. The binding survives its own arrival: the owned text is tracked (`expectedText` / `observed`), so the PRE-FILL empty render is never read as a clear or a Send — a browser run found that mistake erasing the authority in the same effect flush that created it, leaving the guards with nothing to guard. Her OWN unsent work — text, attachments, reference image, the raw file chooser and its previews, and the image-refinement form — is protected across the route unmount the link causes by `composerCustody`, a page-session slot labelled with the owner it was **edited** under (never the latest identity) **and with the sign-in it was typed under**, restored **before** the collision choice so keep/replace acts on the real draft, never consumed when it cannot be shown, and never cleared by another owner's save. The sign-in stamp is what makes a LOGOUT safe rather than lucky: a logout is itself the unmount that hands the draft over, so the save and the invalidation race, and a save carrying a session that has ended is refused instead of written — which also covers a save from a callback that outlived the route. A saved conversation is never joined without an explicit tap, and a hand-off visit suppresses the two mount effects that write without one — **latched for the whole mounted visit**, because the answer was recomputed from `location.state` and this page navigates to itself: opening a saved conversation calls `setSearchParams`, which replaces the entry and takes that state with it, so the pre-seeded auto-send re-armed and called the model on a conversation she had only looked at, under a notice reading "Nothing was sent." | — |
| `src/features/shelly-chat/useShellyChatActions.ts` | pending confirm cards | `sightWordProgress`, `children`, `skillSnapshots`, `activityConfigs`, `days`, `watchLibrary`, `conceptArcs`, `dadLabReports` | Shell only | **GATE** — `rejectReason` refuses any action whose `action.childId` is not a family child or does not match `activeChildId`, so a card built under one child cannot be confirmed under another | — |
| `src/features/today/ExplorerMap.tsx` | the set of explored dates | nothing — a read-only subscription | No — `KidTodayView` only | **SAFE** — performs no write, and a kid profile cannot switch child at all (`setActiveChildId` is a no-op) | — |
| `src/features/today/HelpCardStrip.tsx` | a loaded help card, a video-fetch flag | `helpCards/{childId}__{subject}__{label}` | Selector (Today) | **SAFE** — `docId` is recomputed from the current `childId` and the write goes to that id; the loaded card is re-read whenever it changes | — |
| `src/features/today/KidCaptureForm.tsx` | a typed capture — title, content, a file | `artifacts` | No — `KidTodayView` only | **SAFE** — a kid profile's `setActiveChildId` is a no-op, so this form cannot be re-targeted; the `childId` prop is `child.id` from the kid's own view | — |
| `src/features/today/KidChapterPool.tsx` | recorded chapter audio awaiting save | `chapterResponses`, `artifacts` | No — `KidTodayView` only | **SAFE** — same capability answer: a kid profile cannot switch child | — |
| `src/features/today/KidExtraLogger.tsx` | a picked extra activity and minutes | `days` (the day log) + `xpLedger` via `addXpEvent` | No — `KidTodayView` only | **SAFE** — same capability answer: a kid profile cannot switch child | — |
| `src/features/today/KidTodayView.tsx` | choices, captures, celebration state | `days`, `artifacts`, `dailyArmorSessions` | No — kid profiles only | **SAFE** — `TodayPage` returns this view for a kid profile, and a kid profile's `setActiveChildId` is a no-op; every prop below it is `child.id` | — |
| `src/features/today/LessonVideoDialog.tsx` | a picked video, an exclusion list | `hours` — the logged watch entry | Selector (Today) | **RESET** — an identity effect keyed on `childId\|date` clears the pick, the exclusions and the logged confirmation and calls `onClose`, so a video found for one boy can never be logged against the other; the caller's scope notice names it. **No hours arithmetic changed** (`DOC-25`'s four terms; the fold is asserted with a positive control in `LessonVideoDialog.childSwitch.test.tsx`). Fixed by AUDIT-228 | — |
| `src/features/today/TodayPage.tsx` | a strand-session draft, edit-mode move/swap targets, energy and plan type | `days`, `dailyPlans`, `artifacts`, `scans`, `activityConfigs` | Shell only — its own `ChildSelector` went with `UX-425` | **RESET** — a scope guard keyed on `childId\|date` closes the strand dialog, the move and swap targets and the watch picker, and `todayScope.todayScopeResetNotice` names in words what it closed and who it was for (RESET's second half: make the loss visible); `TodayChecklist` is keyed on the same scope and reports its own four open decisions up so the remount is not silent. Energy and plan type are `GATE`d separately by `useDailyPlan` (`UX-345`). The chapter-question batch run (`UX-464`) is in-flight work that **BIND**s rather than resets: `generateChapterQuestionsInBatches` writes the book and the `children` captured at the tap through `applyChapterPoolToAll` (every child's pool for that book, never the live child), and its progress line is keyed on the book, which both boys share. Fixed by AUDIT-228 | — |
| `src/features/today/useBookProgress.ts` | the loaded `BookProgress` | `bookProgress/{childId}_{bookId}` | Selector (Today, Planner) | **SAFE** — the document id is rebuilt from the current `childId` at the write, and the subscription resets on a prop change | — |
| `src/features/today/useDailyPlan.ts` | the loaded `DailyPlan` | `dailyPlans/{date}_{childId}` — merge-only | Selector (Today) | **GATE** — this row named the hazard and then **dismissed it wrongly** (Codex round 4). The id is rebuilt from the live `childId`, but `saveDailyPlan` spreads `dailyPlan?.sessions`, and the child-change effect did not clear `dailyPlan` before its `getDoc` — so a toggle in that window wrote the previous child's `sessions` onto the new child's plan under `merge: true`. Now: the plan is dropped **during render** on a target change, and a failed read sets `loadFailed` rather than passing as an empty day (which would have written `sessions: []` over a day that has some — the half of the report that did not hold turned out to be its own defect). `saveDailyPlan` refuses unless `dailyPlanIsEditable`, and `DayStatusRow`'s two controls are dead while it does. Fixed by FIX-223 (UX-345) | — |
| `src/features/today/useUnifiedCapture.ts` | a staged capture — photo, note, which checklist item | `artifacts`, `scans`, `days`, and (parent only) `activityConfigs` / `childSkillMaps` / `skillSnapshots` | Selector (Today) | **SAFE** — and the line that makes it true: `handleUnifiedCapture` is a `useCallback` over `childId`, so an invocation already running when the parent switches keeps the child it was tapped for, and every collection above is written from that closure. Its one shared write is the day-log lane, which since `UX-357` refuses a document composed for another day rather than re-stamping it, and says so. The dialog that opens it is closed by the page's scope guard | — |
| `src/features/watch/useWatchItemCompletion.ts` | which checklist item is being completed | `days` + `artifacts` | Selector (Today) | **SAFE** — the completion writes into `dayLog`, the document the caller passed, and stamps the `childId` of that same day log | — |
| `src/features/watch/useWatchLibrary.ts` | the family's vetted videos, a `trackedChild` marker | `watchLibrary` — `addDoc` / `updateDoc` by id | Selector (Planner, Today) | **SAFE** — the library is family-scoped with a `childId \| 'both'` filter; vetting writes the caller's body and edits address a video by its own id | — |
| `src/features/weekly-review/WeekPaceSection.tsx` | a clock — the instant the positions sentence is read against (`UX-407`) | nothing; it writes no document of any kind | Shell only — Review's and its own `ChildSelector` both went with `UX-425` | **SAFE** — the only state in the file is `clock`, a `Date` re-seeded during render whenever the page's own `now` changes, and it is not a person's work: nothing is typed, nothing is dirty and nothing can be lost. The section's every number comes from `useWeekHours`, which is keyed on `(familyId, childId, weekKey)` and re-reads on a switch, and the file names no Firestore writer at all — asserted by its own suite's source scan. It joined this census when `UX-407` gave the sentence a clock that advances; the heuristic over-matches on purpose and this is the row that costs | — |
| `src/features/weekly-review/WeekReflectionCard.tsx` | the parent's answer and note, before Save | `weeklyReviews/{weekKey}_{childId}.reflection` — single-key merge | Selector (Weekly Review) | **GATE** — `seeded` is compared during render against `(docKey, storedKey)` and re-seeds unless the answer is `dirty`, so the card cannot carry one child's answer into another's document | — |
| `src/features/weekly-review/WeekRetryControl.tsx` | one *Try again* attempt's phase (`pending` / `failed`) and an in-flight ref (`UX-420`) | nothing itself — it calls `generateWeeklyReviewNow`, whose writes go to `weeklyReviews/{weekKey}_{childId}` for the child and week **in the request** | Shell only — Review has no in-page selector since `UX-425` | **SAFE** — the request carries the `childId` and `weekKey` it was tapped for (`retryWeeklyReview({ familyId, childId, weekKey })`, captured when the tap's closure was made), so a switch mid-call cannot retarget it; and the phase is stored under `stateKey` (the child and the week, joined) and read only when that key matches, so a pending or failed outcome is never shown on the other boy's week. Nothing typed, nothing dirty, nothing to lose | — |
| `src/features/weekly-review/WeeklyReviewPage.tsx` | accept/reject ticks for pace adjustments | `weeklyReviews` — a transaction over `adjustments` | Shell only — Review's and its own `ChildSelector` both went with `UX-425` | **RESET** — `loadedChildId` is compared during render and the decision draft is cleared on a change; Apply then resolves the draft against the document's current adjustments inside a transaction | — |
| `src/features/workshop/MyGamesGallery.tsx` | a type filter, a child filter, a delete target | `storyGames` — deletes by document id | Shell only | **SAFE** — every delete addresses a game by its own id and permission is checked against `game.childId`, the document's own field | — |
| `src/features/workshop/PlaytestReviewView.tsx` | per-card review states, an edit draft | `storyGames/{gameId}` | Shell only | **HIDE** — reached only through `WorkshopPage`, whose derived `renderPhase` closes every phase gate while the header is on another child | — |
| `src/features/workshop/VoiceRecordingStep.tsx` | recorded audio awaiting upload | `storyGames/{gameId}` + Storage | Shell only | **HIDE** — same gate; and the write targets `gameId`, the document's own id | — |
| `src/features/workshop/WorkshopPage.tsx` | a whole multi-step wizard workflow | `storyGames`, `artifacts`, `xpLedger`, the art quota | Shell only | **HIDE** — `workflowChildId` is stamped at creation and `renderPhase` is derived from `workflowLeftItsChild`, closing all fifteen phase gates; an in-flight run is identified by a token so a late completion cannot be adopted (UX-324 rounds 2, 4, 5) | — |

### 5b. Second editors on a surface already in the registry

The derivation is **per file**, so a page with two independent editors gets one registry row. These
are the second editors — hand-maintained rather than derived, and listed here so that "the row above
says RESET" is never read as "everything on that page is answered".

| Second editor | Child-scoped state it holds | What it writes | Verdict | Severity |
|---|---|---|---|---|
| `PlannerChatPage` and `FoundationsTab` via `RefreshSuggestion` (UX-503) | request and pending snapshot, plus feedback local to the initiating view | `learnerModels/{childId}` via `generateLearnerSynthesisNow` | **BIND** — the selected family and child own both the in-flight request and the wait for a changed snapshot across routes. The parent control drops local feedback on profile, child or suggestion changes. Only the live record determines freshness. | — |
| `PlannerChatPage`'s model inputs — `snapshot`, `weekPlan`, `hoursPerDay` | the previous child's skill snapshot | nothing directly; they reach the planner prompt | **RESET** — the listener's `if (snap.exists())` made it replace-only, so a child with no snapshot document, or one whose read failed, was planned against his brother's working levels and priority skills. Both arms now clear: a missing document and a **failed read** alike, which is deliberate rather than lazy — the only two outcomes available are "this child's snapshot" and "none", and the wrong child's is not one of them. The other two values were checked and need nothing: `weekPlan` is keyed on `weekRange.start` alone (a week document is the family's), and `hoursPerDay` re-derives from `dailyRoutine`, which is already filtered by `activeChildId`. Fixed by FIX-232 (UX-334) | — |
| `DispositionProfile`'s cached AI narrative — `result` | one child's generated disposition narrative | nothing — display only | **RESET** — `overrides` and `editingKey` were already cleared, which is why the cross-child *write* was unreachable; `result`, `cacheAge` and `aiGeneratedAt` were only ever **replaced**, and only when the new child happened to have a fresh cache, so one boy's paragraphs were read under his brother's name. All three now clear, and a `cancelled` flag closes the same defect's second door — `getDoc` is a round trip, and a switch during it let the previous child's cache land after the clear. **No notice**: the narrative is a 24-hour Firestore cache, nothing a person made is lost, and the honest fallback is this section's own Generate door. Fixed by FIX-232 (UX-337) | — |
| `RecordsPage`'s Manual Hours Adjustment form | typed minutes, a reason, a subject | `hoursAdjustments` — one document | **RESET** — `adjChildId` re-synced to the new child while the typed minutes and reason stayed. `adjFormChildId` is now compared during render, the draft is cleared through `hoursAdjustmentOwnership.ts`, and an `Alert` names both children; the date is restored but deliberately does **not** count as a typed draft, so a saved adjustment cannot raise a false *"wasn't saved"* on the next switch (UX-329's own round-4 finding, one form over). **No hours math changed** — `DOC-25` attribution-only, all four terms in PR #1823. Fixed by FIX-223 (UX-340) | — |

### Stonebridge delegated persistence (UX-475, 2026-11-01)

`useStonebridgeProgress.ts` still owns child-scoped reads, pending writes and celebrations, but delegates datastore mutations to `stonebridgeProgressWrite.ts`; it no longer matches the direct-write candidate heuristic. Its former registry row is therefore removed from the derived table, not from review coverage. The hook binds writes to the issuing family/child, uses unique visit identity for display and celebrations, retains per-child write lanes and recovery facts, and requires atomic create-if-absent or source-content comparison before persisting. The helper holds no mounted draft and takes family/child as arguments. Actual-hook lifecycle and multi-client transaction tests cover this boundary; the heuristic itself is unchanged. A fresh mount still cannot distinguish deleted history from a never-created document without a stored tombstone; this change adds no schema.

## 6. What the heuristic cannot see

The derivation over-matches on purpose — a surface it catches that turns out to be fine costs one SAFE
row, and a surface it cannot see is a hole. Three shapes it still misses, each checked by hand:

1. **A child id threaded through props as something other than `childId: string`.** A component taking
   `child: Child`, `operatorId`, or a whole `dayLog` is not matched. Hand-checked: `LabReportForm`
   (takes `children`, whole-family by DATA-04), `KidTodayView`'s tree (takes `child`, kid-only so
   unswitchable), `MonthlyReviewReader` (takes `review`, which carries its own `childId`). None is a
   new member of the class.
2. **State held in a `useRef` rather than `useState`.** A ref is invisible to `HOLDS_STATE`.
   Hand-checked: the refs that matter here are all **fixes** — `useTranscription.lastChildIdRef`,
   `CurriculumTab.activeChildIdRef`, `useShellyChatActions.activeChildIdRef`,
   `WorkshopPage`'s run token — i.e. the pattern is used to *bind*, not to hold a draft.
3. **A custom hook wrapping `useActiveChild`.** There is none: `useActiveChild` has 69 readers and
   every one of them is a surface or a component, not a re-export. `useProfile` sits *below* it, not
   around it.

A fourth, deliberate exclusion: `src/test/` is not scanned. It holds the vitest setup and shared
assertion helpers, and this registry's own modules quote `useActiveChild` in their prose — scanning
them would have the guard counting itself.

Where the over-match shows up: several prop-arm rows are SAFE because the file's **props interface**
declares `childId: string` on its own line, which is the same shape as an object-literal shorthand
submit. `StonebridgeMissionCard` is the clearest case. Tightening the pattern to shorthand-only would
drop five rows and lose one hook-arm file — a worse trade than five SAFE rows with a reason. The
positional arm added in round 1 over-matches harder still (any call naming a child id, `doc(col,
childId)` included) and it is worth every one of the 14 rows it cost: it is the arm that sees
`CertificateScanSection`.

**A fourth shape it could not see, and now can.** Round 1's finding is recorded here rather than
quietly fixed, because it is the evidence for how this list should be maintained: the answer to a
missed surface is to widen the derivation, never to add the file to the table by hand. A hand-added
row fixes one case and leaves the guard reporting green on the next one.

## 7. What this run changed, and what it did not

**Fixed (4).** Each with a test whose last case fails when the fix is reverted:

- `RecordsPage`'s Historical Hours dialog — **RESET**, owner-authorised in advance on the UX-327
  terms. `historicalHoursOwnership.ts` decides whether a draft was typed and what the parent is told;
  the page clears the draft during render and Save goes dead. **No hours math changed** — not the fold,
  the rounding, the subject split, the `4.33` constant or the shape of a written adjustment — and the
  test asserts it rather than claiming it (12 typed hours still writes 720 minutes).
- `SaleEntryForm` — **RESET**, with the dropped sale named in kid copy held to the shared bar.
- `KitBuilderForm` — **BIND**, with *"This kit will be saved for …"* shown before the tap.
- `CertificateScanSection` — **RESET**, found by Codex round 1 on this PR. A scanned certificate held
  for Confirm was applied to whoever was active at the tap, writing `activityConfigs` and
  `skillSnapshots`; it now drops on the change and says to scan again, matching `stagedChildId` forty
  lines below it on the same tab. It **prevents** a write rather than changing one, so the
  `skillSnapshots` lane is untouched — no new write path, no change to what `applyUpdate` does.

**Filed, not fixed (14 items under 13 ids).** `UX-331` … `UX-343`. This paragraph is `AUDIT-222`'s own
record and stands as written; **`FIX-223` has since closed the five P1s**, including all four of the
rail-blocked items below — see §9. Four of them are on rails that run may not touch and
say so in their rows: `ArmorTab` and `AvatarAdminTab` write `xpLedger`; `useQuestSession` writes
`hours`, `skillSnapshots` **and** `xpLedger`; `RecordsPage`'s Manual Hours Adjustment form writes
`hoursAdjustments`, and the owner's authorisation named the Historical Hours dialog specifically.
Those are propose-and-confirm decisions, not this run's to make.

**Not done** *(as `AUDIT-222` wrote it, 2026-09-10)*. The switcher stays off
(`CHILD_SWITCHER_ENABLED === false`); flipping it back is its own one-line PR once the P1s here are
cleared. (They are, as of `FIX-223` — the P2s and P3s are not, and the flip is still nobody's side
effect.) The eight in-page `ChildSelector`s stay (owner: later) — and it is worth restating that they
are why these fixes are not deferred: `RecordsPage`, `TodayPage`, `CurriculumTab`, `ArmorTab` and
`MyAvatarPage` can all be re-targeted **today**, with the shell switcher off.

**Since done (`FIX-231`, 2026-09-11).** The flip happened, and it was nobody's side effect: it is an
owner decision — *"Turn the switcher ON, and make Today's chip the same one"* — taken with the P2s
and P3s still open, on the reading this paragraph itself gives. Every one of the six sits on a
surface with its own in-page child control, so each was already reachable with the constant `false`;
what the flip changes is how many taps it takes to reach them, not whether it can be done. Against
that: the shell naming the active child and offering no way to change it is the root cause of the
owner's report of the week, and `UX-362` is the same defect on Today.

**One exception, found by this run's own review round 2 and fixed here rather than deferred.**
`UX-333` (`useBackgroundReimagine`) is the single open row reading **Shell only** — Books has no
in-page `ChildSelector` — so the sentence above is not true of it: the flip is what opened it, and on
a legacy book with no `createdFor` a finished reimagine was filed under whoever the header was on when
the paid call returned. **A run that flips the constant owns the rows the flip creates.** It is BIND
(the `UX-327` answer: the work is done and was paid for, so bind the write rather than discard the
result). The reading after that fix, pasted:

```
by verdict: {"BIND":7,"HIDE":3,"RESET":17,"GATE":10,"SAFE":57}
by severity: {"P1":0,"P2":4,"P3":1,"—":89}
census problems: 0
```

`FIX-232` closes the remaining five.

## 8. The shell rule

**Since `UX-425` the shell is the ONLY rule.** There is one child control in the product — the
`ChildSwitcherChip` in `AppShell`, rendered once per viewport (the mobile header below 900px, the
desktop sidebar above; the mobile drawer shares `NavContent` and passes `showChildChip={false}`,
because the header's chip is visible above the open drawer). A surface that needs to say *whose*
record it is names the child in its own heading or renders the shared `ActiveChildLine`; it does not
offer a way to change him. The **profile** switch between parent and child (`ProfileMenu`) is a
different thing and is untouched, by the owner's own sentence.

`DOC-24` stated the design rail; `CLAUDE.md` now carries the checkable form of it:

> A new surface that reads `useActiveChild` — or is handed a scoped identity — and holds editable
> state **declares its verdict when it is written**, not when a reviewer finds it. The five verdicts
> are the vocabulary, this census is the registry, and
> `src/test/childSwitchSurfaces.invariant.test.ts` is the enforcement.

## 9. What `FIX-223` closed (2026-09-10)

The five open P1s, in the order they are **reachable** rather than the order they were filed — four of
them through in-page `ChildSelector`s that have always existed, with the shell switcher still off.

| Id | Surface | Verdict applied | The one thing it changes |
|---|---|---|---|
| `UX-345` | `useDailyPlan` | **GATE** | the loaded plan is dropped during render, and a failed read is flagged rather than passing as an empty day |
| `UX-344` | `useSkillMap` + `LearningMap` | **GATE** | same rule, one definition (`core/hooks/childScopedGate`); the drawer offers no status buttons while the map is un-writable |
| `UX-340` | `RecordsPage`'s Manual Hours Adjustment form | **RESET** | the typed adjustment is cleared and the loss named, on the same rail as the dialog above it |
| `UX-336` | `ArmorTab`'s award form | **RESET** | the draft and the Correction confirm dialog go together — that dialog's own button calls `doAward` |
| `UX-339` | `useQuestSession` | **BIND** | the owner is captured at `startQuest` and resolved at the top of the hook, so all thirty write sites follow the session |

**Three of them cross a propose-and-confirm rail** — `UX-336` (`xpLedger`), `UX-340`
(`hoursAdjustments`) and `UX-339` (`hours` + `skillSnapshots` + `xpLedger`) — and are landed as
**attribution-only** fixes under `CLAUDE.md`'s 2026-09-10 pre-authorisation, whose four terms the PR
body states one by one. No number, fold, rounding, bucket or threshold moves; nothing is stored that
was not stored before; the unchanged arithmetic is asserted with a positive control rather than
claimed; and no existing row is rewritten. Rows already misattributed are **data** — correcting
history is a separate proposal that still stops for a decision, and none was found to file.

**`UX-339`'s verdict was prescribed but not argued**, so this run argued it and agrees: a quest in
flight is unsaved, expensive (paid model calls, a child's attention, an idle-aware timer counting real
minutes) and — the decider — **already partly written**, because `bankAnswerReward` banks a diamond
and its XP as each correct answer arrives. RESET would discard a half-answered quest and orphan those
diamonds against a session recorded for someone else; HIDE would hide a *running* write rather than
prevent one; GATE answers a question about a read that settled long ago. BIND is the only one of the
five that fits, and `questSessionOwner.ts` says so in full.

**Two of the five were SAFE rows a review round overturned** (`UX-344`, `UX-345`), which is why §4's
correction paragraph is the most important thing in this document and why it is left standing rather
than tidied away now that both are fixed.

