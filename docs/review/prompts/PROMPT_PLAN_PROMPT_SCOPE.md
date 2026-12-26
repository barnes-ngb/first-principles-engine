# PROMPT — The planner's server prompt describes one child, and argues with itself

> **Run in:** Claude Code web, on the repo. **Two stages. Stop after stage 1 for the owner.**
> **Written:** 2026-12-26, against `62f30d5`. The finding has no ledger row yet: take the next free `UX-` id.

## The finding

`functions/src/ai/tasks/plan.ts` builds every weekly plan. Its instruction sections are fixed text, whoever
the plan is for.

**1. London's plan is written from Lincoln's day.** `handlePlan` was run with `childData.name = "London"`, the
context slices and the model call mocked, and the assembled prompt captured. It ran to 30,476 characters. The
fixed text says **Lincoln 26 times and London 0 times**. It includes *"BLOCK 3 — LINCOLN'S CHOICE"*, *"Lincoln does
handwriting during this"*, *"this is Lincoln's frontier"*, and *Narnia* and *GATB* as the named materials whatever
the family is using. London's own name and skills do arrive, in the context slices above it.

**2. It gives opposite orders about repetition.**

| Says every day | Says not every day |
|---|---|
| `plan.ts`: routine items *"MUST appear on EVERY day … Do NOT … skip any"* | `plan.ts`: *"DAILY VARIATION — NOT EVERY ITEM EVERY DAY"*, with `3x` = three days |
| `buildPlannerPrompt`: *"Every day MUST include ALL of these activities"* | `plan.ts`: Block 6 items *"rotate across the week (not every day)"* |

This is the prompt half of `UX-208` / `UX-284`. Those rows say cadence never reaches the model. It does, through
the activity-configs section, and is then overruled.

**3. Smaller ones, same file family.** The size limit is 6,000 tokens in `chat.ts` and 4,000 in
`buildPlannerPrompt`. Day totals are hard-coded (*"~155-175m"*, *"Never … over 185m"*) beside a budget taken from
the family's routine. `buildPlannerPrompt` tells the model *"Recent weekly reviews show 0% completion on 13-item
days"* on every request, as if it had just been measured.

## Stage 1 — make the text about this child (safe to build now)

- Use the child's name, or neutral wording, throughout. Branch on **capability or data, never on a name**.
- Name the family's own book and programs from the data already loaded. Name none when there are none.
- Remove the fixed 0%-completion sentence. Keep the advice to aim for fewer items.
- Test: build the prompt for each child, and assert it never names the sibling in the instruction sections.
  Positive control: restoring one old line must fail the test.
- Change **no** minutes, budget, cadence or schema. Do not touch `CHARTER_PREAMBLE`. It also hard-codes both boys'
  ages, which will go stale; raise that with the owner instead.

**Stop here.** Post before and after prompts for both children for the owner to read.

## Stage 2 — owner decision, do not build

Which wins, *every day* or the activity's own cadence? It decides what a day contains, and it belongs with
`UX-206` / `UX-208` / `UX-209` / `UX-284`. `CLAUDE.md` records that half of that change is worse than none.
