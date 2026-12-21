# First Principles Engine — System Prompts Reference (v4)

> Generated from source: `functions/src/ai/` — chat.ts, chatTypes.ts, contextSlices.ts, tasks/\*, evaluate.ts, generate.ts, imageGen.ts
>
> Last updated: 2026-08-28 (AI-docs↔code validation run: Opus 4.8 pilot marked suspended (evaluate + learnerSynthesis back on Sonnet 5, per `models.ts` 2026-07-16); §3 slice table + task→slice mapping re-synced against `contextSlices.ts` TASK_CONTEXT (9 newer slices added; plan/quest/scan/disposition/shellyChat rows were stale — disposition and shellyChat DO use buildContextForTask now); generateStory maxTokens is `maxTokensForPageCount()` (scaled), not a fixed 6144; added generateCompliancePack/sweepCompliancePacks/submitCatalogOrder to the Standalone CFs table; section 4 prose still lags — missing dedicated write-ups for reviseStory, chapterQuestions, bookLookup, lessonVideo, monthlyReview, foundationsReview, helpCard)

---

## Table of Contents

1. [Architecture Overview](#1-architecture-overview)
2. [Model Selection](#2-model-selection)
3. [Context Slices](#3-context-slices)
4. [Task Handlers](#4-task-handlers)
5. [Output Schemas](#5-output-schemas)
6. [AI Guardrails](#6-ai-guardrails)

---

## 1. Architecture Overview

### Task Dispatch Flow

```
Client (React)                    Cloud Functions (Firebase)
─────────────────                 ──────────────────────────
src/core/ai/useAI.ts              functions/src/ai/
  → calls 'chat' CF                 chat.ts
     with taskType,                   → validates request
     messages,                        → loads child profile + snapshot
     childId,                         → dispatches to CHAT_TASKS[taskType]
     familyId                              ↓
                                  tasks/index.ts
                                    CHAT_TASKS registry:
                                      plan       → handlePlan
                                      chat       → handleChat
                                      generate   → handleChat
                                      evaluate   → handleEvaluate
                                      quest      → handleQuest
                                      generateStory → handleGenerateStory
                                      reviseStory → handleReviseStory
                                      revisePage → handleRevisePage
                                      workshop   → handleWorkshop
                                      analyzeWorkbook → handleAnalyzeWorkbook
                                      disposition → handleDisposition
                                      conundrum  → handleConundrum
                                      weeklyFocus → handleWeeklyFocus
                                      scan       → handleScan
                                      pageCheck  → handlePageCheck
                                      shellyChat → handleShellyChat
                                      foundationsReview → handleFoundationsReview
                                      chapterQuestions → handleChapterQuestions
                                      bookLookup → handleBookLookup
                                      lessonVideo → handleLessonVideo
                                      helpCard   → handleHelpCard
                                      monthlyReview → handleMonthlyReview
                                           ↓
                                  tasks/<handler>.ts
                                    → buildContextForTask(taskType, ...)  [contextSlices.ts]
                                    → assembles system prompt from sections
                                    → callClaude({ apiKey, model, systemPrompt, messages })
                                    → logAiUsage(db, familyId, ...)
                                    → returns { message, model, usage }
```

### Standalone Cloud Functions (not task-dispatched)

| Function | File | Trigger |
|----------|------|---------|
| `generateActivity` | generate.ts | onCall — lesson card generation |
| `weeklyReview` | evaluate.ts | onSchedule — automated weekly review |
| `generateWeeklyReviewNow` | evaluate.ts | onCall — manual weekly review |
| `analyzeEvaluationPatterns` | tasks/analyzePatterns.ts | onCall — cross-session pattern analysis |
| `generateImage` | imageGen.ts → imageTasks/ | onCall — image generation routing |
| `generateAvatarPiece` | imageTasks/avatarPiece.ts | onCall |
| `generateStarterAvatar` | imageTasks/starterAvatar.ts | onCall |
| `transformAvatarPhoto` | imageTasks/photoTransform.ts | onCall |
| `generateArmorPiece` | imageTasks/armorPiece.ts | onCall |
| `generateBaseCharacter` | imageTasks/baseCharacter.ts | onCall |
| `generateArmorSheet` | imageTasks/armorSheet.ts | onCall |
| `generateArmorReference` | imageTasks/armorReference.ts | onCall |
| `extractFeatures` | imageTasks/extractFeatures.ts | onCall |
| `generateMinecraftSkin` | imageTasks/minecraftSkin.ts | onCall |
| `generateMinecraftFace` | imageTasks/minecraftFace.ts | onCall |
| `enhanceSketch` | imageTasks/enhanceSketch.ts | onCall |
| `transcribeAudio` | tasks/transcribeAudio.ts | onCall — OpenAI Whisper transcription for the voice input module (no system prompt; verbatim audio→text). |
| `healthCheck` | health.ts | onCall |
| `generateLearnerSynthesisNow` | learnerSynthesis.ts | onCall — on-demand Learner Model synthesis (diag panel trigger + client regenerate-on-read) |
| `generateMonthlyReview` | monthlyReview.ts | onSchedule — automated monthly review (1st of month) |
| `generateMonthlyReviewNow` | monthlyReview.ts | onCall — manual monthly review trigger |
| `publishMonthlyReview` | monthlyReview.ts | onCall — mark a monthly review book published (visible to kids) |
| `unpublishMonthlyReview` | monthlyReview.ts | onCall — revert publish |
| `auditMonthlyReviewSources` | monthlyReview.ts | onCall — diagnostic, inspect photo sources for a monthly review |
| `fileFeatureRequests` | feedback/fileFeatureRequests.ts | onSchedule (daily 08:00 CT) — files Shelly-portal feedback as GitHub issues |
| `generateCompliancePack` | records/generateCompliancePack.ts | onCall — compliance evidence zip archive (FEAT-126; non-AI, listed for completeness) |
| `sweepCompliancePacks` | records/generateCompliancePack.ts | onSchedule (daily 04:00 CT) — 24 h retention sweep for generated packs (non-AI) |
| `submitCatalogOrder` | business/submitCatalogOrder.ts | onRequest — the public catalog order endpoint (FEAT-89; the only unauthenticated HTTP function; non-AI) |
| `blockMuncherAsk` | blockMuncherAsk/callable.ts | onCall — Block Muncher "Ask for a change" (FEAT-249): signed-in email user only; files a confirmed child request as an issue through a repository-scoped GitHub App. Off unless both its config and `BLOCK_MUNCHER_APP_PRIVATE_KEY` exist (non-AI; see `docs/BLOCK_MUNCHER_ASK.md`) |

---

## 2. Model Selection

### `modelForTask()` (chat.ts)

Since FEAT-58 the model strings live in one table — `functions/src/ai/models.ts` (`MODEL_BY_TASK` + `resolveModelForTask`); `modelForTask()` in chat.ts is a thin adapter over it so the ~20 existing call sites are unchanged. `models.ts` also owns the `temperature` allowlist (Sonnet 5 / Opus 4.6+ reject the param — only Haiku still receives it) and the per-task reasoning-effort table (`EFFORT_BY_TASK`: `learnerSynthesis` + `monthlyReview` run at `low`).

| Task Type | Model | Use Case |
|-----------|-------|----------|
| `plan` | `claude-sonnet-5` | Weekly plan generation |
| `evaluate` | `claude-sonnet-5` | Reading/math diagnostic evaluation (Opus 4.8 pilot **suspended 2026-07-16** — first live call failed before quality could be assessed; see `models.ts`) |
| `learnerSynthesis` | `claude-sonnet-5` | Learner Model synthesis beat (Opus 4.8 pilot **suspended 2026-07-16** — same; runs at `low` reasoning effort per `EFFORT_BY_TASK`) |
| `quest` | `claude-sonnet-5` | Interactive Knowledge Mine quests |
| `generateStory` | `claude-sonnet-5` | Sight word story generation |
| `revisePage` | `claude-sonnet-5` | Per-Page Review single-page revision (V2 PR-B) |
| `workshop` | `claude-sonnet-5` | Story Game Workshop |
| `analyzeWorkbook` | `claude-sonnet-5` | Workbook page analysis |
| `disposition` | `claude-sonnet-5` | Learning disposition narrative |
| `conundrum` | `claude-sonnet-5` | Weekly conundrum generation |
| `weeklyFocus` | `claude-sonnet-5` | Unified weekly focus + conundrum |
| `scan` | `claude-sonnet-5` | Curriculum photo analysis (vision) |
| `pageCheck` | `claude-sonnet-5` | Before-work page check (vision, prospective) — asks `modelForTask("plan")` so no row in `models.ts` changes; `low` effort, `maxTokens` 1024 |
| `shellyChat` | `claude-sonnet-5` | Parent AI assistant (family context) |
| `foundationsReview` | `claude-sonnet-5` | Foundations Review Chat — subject-scoped concept-state review (FEAT-51) |
| `chapterQuestions` | `claude-sonnet-5` | Chapter book discussion question generation |
| `reviseStory` | `claude-sonnet-5` | Generate Chat AI story revision (full-story context) |
| `monthlyReview` | `claude-sonnet-5` | Monthly review book generation (narrative + photo curation) |
| `bookLookup` | `claude-sonnet-5` | Chapter book title/chapter metadata lookup for "Add a book" form |
| `lessonVideo` | `claude-sonnet-5` | Kid-friendly lesson video finder (web search enabled) for Lesson Video dialog |
| `helpCard` | `claude-sonnet-5` | Today inline teaching help card generation (FEAT-43) |
| `generate` | `claude-haiku-4-5-20251001` | Activity/lesson generation |
| `chat` | `claude-haiku-4-5-20251001` | General chat |

### Standalone Functions

| Function | Model |
|----------|-------|
| `weeklyReview` / `generateWeeklyReviewNow` | `claude-sonnet-5` |
| `analyzeEvaluationPatterns` | `claude-sonnet-5` |
| `extractFeatures` | `claude-sonnet-5` |
| Image generation | `gpt-image-1.5` |
| `enhanceSketch` | `gpt-image-1.5` (image editing) |
| `transcribeAudio` | OpenAI `whisper-1` ($0.006 / minute of audio; logs to `aiUsage` + `transcriptionEvents`) |
| Image prompts (Claude describes scene) | `claude-sonnet-5` |

---

## 3. Context Slices

### How It Works

`contextSlices.ts` defines a `TASK_CONTEXT` mapping that specifies which data slices each task type needs. `buildContextForTask(taskType, ctx)` loads only the relevant slices in parallel and returns an array of prompt sections.

### Slice Definitions

| Slice | Loader | Data |
|-------|--------|------|
| `charter` | (constant) | CHARTER_PREAMBLE — family values, both kids, formation-first principles |
| `childProfile` | formatChildProfile() | Name, grade, priority skills, supports, stop rules from skill snapshot |
| `workbookPaces` | loadWorkbookPaces() | Current position, units/day needed, ahead/on-track/behind status |
| `weekFocus` | loadWeekContext() | Current week's theme, virtue, scripture reference, heart question |
| `hoursProgress` | loadHoursSummary() | Total hours logged since school year start vs 1000-hour MO target |
| `engagement` | loadEngagementSummary() | Activity engagement patterns (engaged/okay/struggled/refused) compressed |
| `gradeResults` | loadGradeResults() | Recent work review results (grades, corrections) |
| `bookStatus` | loadDraftBooksByChild() | Child's draft books (createdBy === childId, status=draft) — title + page count + `bookId`. Prompts "Continue Book: {title}" with the matching bookId. Renders as `{NAME}'S BOOK DRAFTS:` section. |
| `sightWords` | loadSightWordSummary() | Mastered/familiar/practicing/new word counts + weak words list |
| `recentEval` | loadRecentEvalContext() | Most recent evaluation findings for the child |
| `wordMastery` | loadWordMasterySummary() | Quest word progress — mastery levels, struggling patterns |
| `generatedContent` | loadGeneratedContent() | Two buckets: **MOM'S BOOKS** (createdBy='parent' + createdFor=childId, last 30 days) prompts "Read: {title}" as a reading choose-item, and AVAILABLE GENERATED CONTENT (legacy / AI-generated books the child owns, de-duped) with the same pattern. Both include `bookId` inline so the AI can echo it on plan items for deep-linking. |
| `workshopGames` | (from chatTypes) | Workshop game state for story continuation |
| `mastery` | loadMasterySummary() | Per-item mastery chip summary from recent day logs |
| `skillSnapshot` | loadSkillSnapshotContext() | Skill snapshot detail incl. ADDRESS_NOW / RESOLVING / DEFER conceptual blocks |
| `childSkillMap` | loadChildSkillMapContext() | Per-child curriculum knowledge map coverage (read-only, owned by `updateSkillMapFromFindings`) |
| `learnerModel` | loadLearnerModelContext() | Stored `learnerModels/{childId}` synthesis (concept states, whatMattersNext) — never regenerates |
| `recentScans` | loadRecentScansContext() | Recent workbook photo-scan records |
| `activityConfigs` | loadActivityConfigsContext() | Structured activity definitions (workbook pace/config successor) |
| `recentHistoryByDomain` | loadRecentEvalHistoryByDomain() (chatTypes) | Recent eval/quest session history grouped by domain |
| `dayToday` | loadTodayDayLogContext() | Today's day log (checklist state) |
| `dadLabReports` | loadRecentDadLabReportsContext() | Recent Dad Lab reports |

### Task → Slice Mapping

| Task Type | Slices Loaded |
|-----------|--------------|
| `plan` | charter, childProfile, learnerModel, workbookPaces, weekFocus, hoursProgress, engagement, gradeResults, bookStatus, sightWords, recentEval, recentHistoryByDomain, wordMastery, generatedContent, workshopGames, mastery, skillSnapshot, recentScans, activityConfigs |
| `chat` | charter, childProfile |
| `generate` | charter, childProfile |
| `evaluate` | charter, childProfile, sightWords, wordMastery |
| `quest` | charter, childProfile, sightWords, recentHistoryByDomain, wordMastery, skillSnapshot, workbookPaces, recentScans |
| `generateStory` | charter, childProfile, sightWords, skillSnapshot _(FEAT-176: `wordMastery` removed — see below)_ |
| `reviseStory` | charter, childProfile, sightWords, skillSnapshot _(FEAT-176)_ |
| `revisePage` | charter, childProfile, sightWords, skillSnapshot _(FEAT-176)_ |
| `workshop` | charter, childProfile, workshopGames |
| `analyzeWorkbook` | charter, childProfile |
| `analyzePatterns` | childProfile |
| `scan` | charter, childProfile, recentEval, recentHistoryByDomain, skillSnapshot, activityConfigs |
| `pageCheck` | the same slices as `scan` (`buildContextForTask("scan", …)`, reused unchanged — no `learnerModel`) |
| `chapterQuestions` | _(self-loading)_ chapter book content + child profile |
| `bookLookup` | _(self-loading)_ CHARTER_PREAMBLE + raw title + optional child name/age |
| `lessonVideo` | _(self-loading)_ CHARTER_PREAMBLE + child profile (age + motivators + interests) |
| `foundationsReview` | charter, childProfile |
| `helpCard` | charter, childProfile, skillSnapshot, wordMastery, recentScans, recentHistoryByDomain, weekFocus |
| `weeklyReview` | charter, childProfile, learnerModel, skillSnapshot, activityConfigs, recentHistoryByDomain, recentScans, wordMastery, dadLabReports (+ week-scoped context from `assembleWeekContext`). FEAT-74: `learnerModel` grounds pace-adjustments/recommendations in the synthesized frontier; the Sunday cron synthesizes-if-stale **before** generating so the review reads a fresh model. |
| `monthlyReview` | _(self-loading)_ CHARTER_PREAMBLE + aggregated month data (day logs, photos, milestones) |
| `disposition` | charter, childProfile, engagement, gradeResults, recentHistoryByDomain, skillSnapshot, wordMastery — **plus** specialized self-loaded data beyond the slices (4 weeks day logs, 3 recent evals, 5 recent lab reports) |
| `conundrum` | _(self-loading)_ charter preamble + week focus + recent subjects + child profiles |
| `weeklyFocus` | _(self-loading)_ charter preamble + previous 4 weeks' themes + recent subjects + user input |
| `shellyChat` | charter, childProfile, learnerModel, engagement, gradeResults, recentEval, sightWords, weekFocus, wordMastery, workbookPaces, skillSnapshot, childSkillMap, recentHistoryByDomain, recentScans, hoursProgress, dayToday, dadLabReports (per-child; the no-childId general branch loads family-level context instead) |

---

## 4. Task Handlers

### `plan` (tasks/plan.ts)

**System prompt assembly:**
1. Context slices for "plan" (all slices — richest context)
2. Per-child subject time defaults (from `plannerDefaults_{childId}` Firestore doc)
3. Daily routine promotion: extracts routine from user message and re-inserts it in the system prompt with emphasis (CRITICAL INSTRUCTION banner)
4. `PLAN_OUTPUT_INSTRUCTIONS` (JSON schema, rules, size constraints)

**Key behaviors:**
- Outputs raw JSON (no markdown fences) for a 5-day weekly plan
- Each day has must-do (3-4 core items) and choose (enrichment) categories
- Formation block required every day
- MVD-essential items marked for Minimum Viable Day mode
- Token budget: max 6000 tokens, item titles max 6 words

### `evaluate` (tasks/evaluate.ts)

**System prompt assembly:**
1. Context slices for "evaluate"
2. `buildEvaluationPrompt(domain)` — structured diagnostic sequence

**Domains:**
- **reading**: 7-level diagnostic sequence (phonemic awareness → vowel teams), step-by-step guided assessment
- **math**: 6-level sequence (counting → word problems/reasoning)
- **generic**: Simplified for other domains

**Output protocol:**
- `<finding>` blocks after each parent response (skill, status, evidence, notes)
- `<complete>` block when frontier is identified (summary, frontier, recommendations, skipList, supports, stopRules, evidenceDefinitions, nextEvalDate)

### `quest` (tasks/quest.ts)

**System prompt assembly:**
1. Context slices for "quest" (includes `skillSnapshot` with ADDRESS_NOW / RESOLVING / DEFER conceptual blocks + `recentScans`)
2. `buildQuestPrompt(domain, startingLevel?, questMode?, extras?)` — Minecraft-themed interactive assessment
3. Recent evaluation findings injected for adaptive starting level
4. **Phase 2 (Apr 21, 2026):** `extras.activeBlockers` (ADDRESS_NOW + RESOLVING blocks from the snapshot) and `extras.hasRecentScans` (derived from the `recentScans` slice) pulled in by `tasks/quest.ts` before assembly. `buildKnownBlockersSection` and `buildRecentCurriculumSection` inject just before RESPONSE FORMAT in the reading-phonics, math, and comprehension branches.

**Key behaviors:**
- Generates ONE multiple-choice question at a time as `<quest>` JSON block
- 3 options, plausible distractors, text-only (no images)
- Adaptive: level up after 3 correct, level down after 2 wrong
- Question type variety required (never repeat same format consecutively)
- Bonus rounds for confidence building
- `<quest-summary>` block for session summaries
- Findings generated after 2+ data points on a skill
- **KNOWN BLOCKERS (Phase 2):** when the snapshot has ADDRESS_NOW or RESOLVING blocks, 2-3 of the 10 session questions deliberately probe them. Each probe carries `"targetedBlockerId"` matching the block's stable id so `updateBlockerLifecycle` can weight targeted evidence 2× when advancing lifecycle state. Omit or null for non-targeted questions.
- **RECENT CURRICULUM (Phase 2):** when `recentScans` provides a "RECENT WORKBOOK SCANS" section, the AI may (optionally) include 1-2 reinforcement questions tied to the scanned topic. Connection is framed as practice, not a test of today's lesson.

### `generateStory` (tasks/generateStory.ts)

**System prompt assembly:**
1. Context slices for "generateStory": childProfile, sightWords, skillSnapshot (**FEAT-176 dropped `wordMastery`** — see the READING LEVEL bullet)
2. `buildStoryPrompt(input)` — sight word story generator (V2)

**Input:** storyIdea, words[], pageCount, childName, childAge, childInterests, readingLevel, readingLevelAssessed, readingLevelBlock (server-injected, FEAT-176)

**Key behaviors (V2):**
- **Per-child calibration:** vocabulary level driven by the READING LEVEL block (FEAT-176; formerly the WORD MASTERY + SKILL SNAPSHOT context slices), not by a binary age switch. Content stakes (emotional weight, conflict complexity) calibrated separately by `childAge`. No "CVC words" instruction for older children — Lincoln (10) gets age-appropriate prose even when his decoding lags.
- **The reading level is read, not guessed (FEAT-173):** `readingLevel` comes from `storyReadingLevel.resolveStoryReadingLevel` over the child's assessed `skillSnapshots/{childId}.workingLevels` (`phonics` = decoding, 1–8, with its band; `comprehension`, 1–6, when present), which the `chat` dispatcher already loads into `ctx.snapshotData`. With an assessed level the RULES line reads *"Reading level (ASSESSED — {child}'s working level from the Skill Snapshot; keep the decoding demands of the text at or below it …)"*; the old age-derived string (`≤7` → "pre-K to kindergarten", else "1st grade") is the **fallback only**, and the line then says so (*"no assessed level on file yet — estimated from age; a soft hint"*). The CF log line carries `readingLevel=assessed|age`.
- **The story is CHECKED against that level, fixed once, and reported honestly (FEAT-176).** FEAT-173 made the level real but left it abstract — one RULES line, and nothing measured the result; the owner reported books London (6) still could not read. Three things changed:
  1. **The prompt got concrete.** `buildReadingLevelBlock` (`chat.ts`) replaces the single RULES line with a block carried by all three story prompts: the **allowed patterns** for the level (cumulative, with example words), an explicit **BANNED** list naming the bands above it (*"No silent-e words (make, bike). No vowel teams (boat, rain). No two-syllable words."* — a negative list is what a model actually obeys), a **SAFE WORDS** allowlist (the Dolch pre-primer + primer core plus the child's own sight words, `storyLevelContext.ts`), a **sentence shape by level** (`sentenceTargetFor` — L1-2 → 1-2 sentences of 3-6 words … L7-8 → 2-4 of 8-14; `sentenceTargetForAge` is now the fallback only), a **character-names** rule (a name is a word: at Level 2, Sam/Max/Pip, not Marco/Ember/Coral), a worked **example page** at the level, and stated **precedence** over THEME GUIDANCE's `VOCABULARY STYLE`, over the sight-word slice's planner framing, and over WRITING QUALITY's "contractions are fine" (no contractions at Level ≤4).
  2. **`wordMastery` is no longer attached to the three story tasks.** That slice prints `STRUGGLING WORDS: …` plus *"SUGGESTION: Generate or assign a sight word story targeting these struggling words"* — planner guidance that reached a story writer as an instruction to use the child's hardest words, and it was the only concrete word list anywhere in the story prompt. The block's allowlist replaces it.
  3. **The draft is measured.** `storyDecodability.checkStoryReadability` classifies every token orthographically (`minPhonicsLevelForWord`, cumulative bands matching `PHONICS_LEVEL_BANDS`; digraphs and blends both unlock at 3, which closes FEAT-173's open ladder-order question by construction) against a tolerance that scales with level (L1-4: ≤1 hard word/page and ≤5% of tokens; L5-6: ≤2 / ≤10%; L7-8: ≤3 / ≤15%). A failure buys **exactly one** focused revise call (`buildStoryReadabilityFixPrompt` — the story, the failing words, the same level block, nothing else); whichever version has fewer hard words is returned, and the response carries `readability { phonicsLevel, levelSource, passed, hardWords, revised }` so the client's draft turn can say plainly *"— 2 words may be above London's level: castle, ready."* **Never a loop:** one fix, then honesty. When no level is on file the check falls back to Level 2 (age ≤7) / Level 4, marked `levelSource: "age"`, and the client's line says it is an estimate and where to set the real one.
  The CF log line carries `readabilityLevel=N readability=pass|fail hard=N revised=yes|no`, and both calls are billed to `aiUsage`.
- **A word list the parent typed wins (FEAT-172/173, client):** the `words[]` this task receives from the Generate Chat is the parent's typed list when the story idea carries one (`storyPracticeWords.parseRequestedWords`), else the active child's practice list, else `[]`. The prompt block is unchanged — it renders whatever list arrives.
- **Sight-word integration is a soft rule:** "weave 3-5 naturally; leave words out if they don't fit." Not "MUST use every word" — forced injection produced awkward sentences. `missedWords` in the output captures words intentionally skipped.
- **PAGE BEATS templates:** explicit per-page story arc emitted by exported `buildPageBeats(pageCount)` helper. 6-beat arc for ≤6 pages, 10-beat arc for 7-10 pages, proportional expansion beyond. Gives the model a story-shape scaffold instead of free-form pacing.
- **WRITING QUALITY guardrails:** read-aloud sanity check (does it sound right spoken?), natural dialogue with contractions, consistent character names across pages, no run-ons / no typos, ending answers the beginning's question.
- **COPYRIGHT block preserved:** trademarked character names rewritten to original equivalents (Mario → Marco, Peach → Coral, etc.). The JSON example was updated to use an original character name in place of "Link".

**Output:** JSON with `title`, `pages[]` (`pageNumber`, `text`, `sceneDescription`, `wordsOnPage`), `allWordsUsed`, `missedWords`, plus new optional `qualityNotes` field (debug-only — logged to aiUsage, not rendered in the book).

**Model:** `claude-sonnet-5` · **maxTokens:** `maxTokensForPageCount(pageCount, words.length)` (scales with the target AND the word list — FEAT-172: base 8192 + 512/page + 64/word, clamped to [4096, 16384], so 6 / 10 / 14 pages → 11264 / 13312 / 15360 and Shelly's 10 pages + 12 words → 14080; the old fixed 6144 truncated longer books and FEAT-169's diagnostic confirmed FEAT-97's 7168 still cut a 10-page book with a word list short, see `storyPageBudget.ts`) · **temperature:** 0.7 (gated — Sonnet 5 rejects the param, so `callClaude` omits it for this model)

### `revisePage` (tasks/revisePage.ts)

The surgical single-page revision task used during the **Per-Page Review**
(§5.B of `DESIGN_STORY_GENERATION_V2.md`). Distinct from the whole-story
`reviseStory` task that drives the Generate Chat — `revisePage` touches one
page at a time, in response to TTS-read-aloud listener feedback.

> Note: the model is **`claude-sonnet-5`**, not `whisper-1`. (Whisper is the
> separate `transcribeAudio` function that turns the listener's spoken
> feedback into the `feedback` string; the page rewrite itself is Sonnet.)

**System prompt assembly:**
1. Context slices for "revisePage": childProfile, sightWords, wordMastery, skillSnapshot
2. `buildRevisePagePrompt(input)` — single-page reviser with full-story context

**Input:** `pageNumber`, `currentText`, `currentSceneDescription`, `feedback`
(transcribed listener feedback), `fullStoryContext` (`title`, `allPages[]`,
`characterNames[]`), `childCalibration` (`childAge`, `childName`,
`sentenceTarget`, `vocabularyLevel`).

**Key behaviors:**
- **Full-story context for consistency:** every page's text is embedded so the
  revision keeps character names, tone, and pacing intact; only the target page
  is rewritten.
- **Beat preservation:** the revised page keeps its role in the arc (a climax
  stays a climax).
- **Surgical edits:** typo/phrasing feedback fixes the issue without rewriting
  the whole page; "I don't like this page" gets a fresh page that still fits.
- **Reuses the shared `WRITING_QUALITY_BLOCK` and `COPYRIGHT_BLOCK`** and the
  per-child `sentenceTargetForAge` / `contentStakesForAge` calibration helpers.
- **Model decides `regenerateImage`:** "yes" when the visual scene meaningfully
  changes, "no" for pure text fixes. The client only calls image generation on
  "yes" (background regen — the kid keeps reading the revised text).

**Output:** JSON with `newText`, `newSceneDescription`, `wordsOnPage[]`,
`regenerateImage` (`"yes" | "no"`), and optional `qualityNotes` (debug-only).

**Model:** `claude-sonnet-5` · **maxTokens:** 2048 · **temperature:** 0.7

### `workshop` (tasks/workshop.ts)

**System prompt assembly:**
1. Context slices for "workshop"
2. Workshop-specific system prompt (board games, adventure games, card games)

**Key behaviors:**
- Story Game Workshop — generates interactive game content
- Adapts to child's reading level and interests

### `analyzeWorkbook` (tasks/analyzeWorkbook.ts)

**System prompt assembly:**
1. Context slices (minimal — uses modelForTask)
2. Analyzes workbook page images for grading/feedback

### `chat` / `generate` (tasks/chatHandler.ts)

**System prompt assembly:**
1. Context slices for "chat" (charter + childProfile only)

**Key behaviors:**
- Generic conversational handler
- Used for both "chat" and "generate" task types
- Lightest context — just charter values and child profile

### `disposition` (tasks/disposition.ts)

**System prompt assembly:**
1. Context slices for "disposition" via buildContextForTask (charter, childProfile, engagement, gradeResults, recentHistoryByDomain, skillSnapshot, wordMastery)
2. Custom narrative prompt: assess HOW a child approaches learning (portfolio over grades)
3. 5 dispositions: Curiosity, Persistence, Articulation, Self-Awareness, Ownership
4. Levels: growing / steady / emerging / not-yet-visible; Trends: up / stable / down / insufficient-data

**Specialized data loading beyond the slices (4-week window):**
- Recent day logs (4 weeks) aggregated by week: completion rates, engagement patterns, evidence, subject minutes
- Recent evaluation sessions (3 most recent completed)
- Recent Dad Lab reports (5 most recent) with child contributions

**Output:** JSON with `profileDate`, `periodWeeks`, 5 disposition objects (level, narrative, trend), `celebration`, `nudge`, `parentNote`

**Tokens:** 4096

### `conundrum` (tasks/conundrum.ts)

**System prompt assembly:**
1. CHARTER_PREAMBLE (self-loaded)
2. Open-ended scenario design principles (no single right answer, for family discussion)
3. Age context: Lincoln (10), London (6)

**Data loading:**
- Current week's focus (theme, virtue, scripture, heart question)
- Recent subjects from last 7 days of day logs
- All children profiles

**Output:** JSON with `title`, `scenario` (2-3 paragraphs, readable by 6-year-old), `question`, `angles` (3 valid perspectives), `lincolnPrompt` (deeper), `londonPrompt` (simpler), `virtueConnection`, `subjectConnection`

**Tokens:** 2048

### `weeklyFocus` (tasks/weeklyFocus.ts)

**System prompt assembly:**
1. CHARTER_PREAMBLE (self-loaded)
2. 4 recurring Stonebridge characters (Mayor Oakley, Tinkerer Maple, Story Keeper Wren, Elder Ironroot)
3. Lincoln → engineering/building, London → stories/drawing
4. Cohesion requirement: theme → virtue → scripture → conundrum → connections

**Data loading:**
- User input (read-aloud book, subjects, notes)
- Previous 4 weeks' themes/virtues/conundrums (for continuity, no repeats)
- Recent subjects from last 7 days

**Output:** Large JSON with `theme`, `virtue`, `scriptureRef`, `scriptureText`, `heartQuestion`, `formationPrompt`, and nested conundrum object with Stonebridge scenario, `lincolnPrompt`, `londonPrompt`, `readingTieIn`, `mathContext`, `londonDrawingPrompt`, `dadLabSuggestion`

**Tokens:** 4096

### `enhanceSketch` (imageTasks/enhanceSketch.ts)

**Standalone onCall function** (image generation, not task-dispatched).

- Downloads child's sketch from Firebase Storage
- Enhances into polished children's book illustration via gpt-image-1.5 `editImage()`
- 4 style options: storybook (default), comic, realistic, minecraft
- Saves enhanced image back to Storage, returns download URL
- Logs usage to aiUsage collection

### `scan` (tasks/scan.ts)

**System prompt assembly:**
1. Context slices for "scan" (childProfile + recentEval via buildContextForTask)
2. `buildScanSystemPrompt(childName, childGrade, contextSections)` — workbook/worksheet photo analysis

**Key behaviors:**
- Uses `callClaudeWithVision` — accepts image data in the first message
- Analyzes page type, subject, specific topic, skills targeted
- Compares against child's skill snapshot for level alignment
- Outputs JSON with `pageType`, `subject`, `specificTopic`, `skillsTargeted[]`, `estimatedDifficulty`, `recommendation` (do/skip/quick-review/modify), `estimatedMinutes`, `teacherNotes`
- Notes neurodivergent-friendly concerns (dense text, too many problems)

### `pageCheck` (tasks/pageCheck.ts)

The before-work page check — **prospective**: a photo of a page the student has NOT done yet, asking whether it looks about right for them today. A distinct task name rather than a `scan` payload flag, so an older dispatcher rejects it (`invalid-argument`, writing nothing) instead of running it as an ordinary scan, and the dispatcher excludes it from the workbook `activityConfigs` backfill by name (`prospectiveCheck.ts` `isPageCheckTask`). The handler reads no purpose field and always builds `buildProspectiveCheckPrompt` (from `tasks/scan.ts`); the only write is its own `aiUsage` row. Client caller: `TaskType.PageCheck` from Today.

### `shellyChat` (tasks/shellyChat.ts)

**System prompt assembly:**
1. Per-child branch: buildContextForTask("shellyChat") — a 17-slice set (second only to `plan`'s 19; incl. learnerModel, skillSnapshot, childSkillMap, dayToday, dadLabReports)
2. General branch (no childId): loads family-level context (charter summary, all children profiles, week theme/virtue, conundrum title)
3. Builds a parent-focused assistant prompt with full family context + the portal action grammars (confirm-gated `ChatAction` kinds — see `docs/barnes-shelly-chat-portal-design.md`)

**Key behaviors:**
- General-purpose AI assistant for Shelly (parent user)
- Has family context: charter values, children profiles, weekly focus
- Thread-based conversation stored in `shellyChatThreads` collection
- Sonnet model for complex reasoning and contextual advice

### `analyzeEvaluationPatterns` (tasks/analyzePatterns.ts)

**Standalone onCall function** (not dispatched through CHAT_TASKS).

- Loads historical evaluation sessions for a child
- Builds a pattern analysis prompt asking Claude to identify conceptual blocks
- Returns structured analysis of learning patterns across sessions

---

## 5. Output Schemas

### Plan JSON

```json
{
  "days": [
    {
      "day": "Monday",
      "timeBudgetMinutes": 185,
      "items": [
        {
          "title": "Activity name (max 6 words)",
          "subjectBucket": "Reading | LanguageArts | Math | Science | SocialStudies | Other",
          "estimatedMinutes": 30,
          "skillTags": ["optional.dot.delimited.tag"],
          "isAppBlock": false,
          "accepted": true,
          "mvdEssential": false,
          "category": "must-do | choose"
        }
      ]
    }
  ],
  "skipSuggestions": [
    { "action": "skip | modify", "reason": "...", "replacement": "...", "evidence": "..." }
  ],
  "minimumWin": "One sentence describing minimum viable accomplishment."
}
```

### Evaluation Finding (`<finding>` block)

```json
{ "skill": "phonics.cvc.short-a", "status": "mastered | emerging | not-yet", "evidence": "Read 5/5 -at words", "notes": "Quick and confident" }
```

### Evaluation Complete (`<complete>` block)

```json
{
  "summary": "2-3 sentence summary",
  "frontier": "One sentence: next learning edge",
  "recommendations": [{ "priority": 1, "skill": "...", "action": "...", "duration": "2 weeks", "frequency": "Daily, 10 min", "materials": ["..."] }],
  "skipList": [{ "skill": "...", "reason": "..." }],
  "supports": [{ "label": "...", "description": "..." }],
  "stopRules": [{ "label": "...", "trigger": "...", "action": "..." }],
  "evidenceDefinitions": [{ "label": "...", "description": "..." }],
  "nextEvalDate": "YYYY-MM-DD"
}
```

### Quest Question (`<quest>` block)

```json
{
  "level": 2,
  "skill": "phonics.cvc.short-o",
  "prompt": "What word is this?",
  "stimulus": "dog",
  "phonemeDisplay": "/d/ /o/ /g/",
  "options": ["dig", "dog", "dug"],
  "correctAnswer": "dog",
  "encouragement": "The middle sound is /o/ like in 'hot'!",
  "bonusRound": false,
  "targetedBlockerId": null,
  "finding": null
}
```

`targetedBlockerId` (Phase 2) is optional and set to the exact stable id of a KNOWN BLOCKERS entry when the AI deliberately targets it; omitted or null otherwise.

### Quest Summary (`<quest-summary>` block)

```json
{
  "summary": "2-3 sentence summary",
  "frontier": "One sentence: next learning edge",
  "recommendations": [{ "priority": 1, "skill": "...", "action": "...", "duration": "2 weeks", "frequency": "Daily, 8-10 min" }],
  "skipList": [{ "skill": "...", "reason": "..." }]
}
```

### Story Generation

```json
{
  "title": "Story Title",
  "pages": [
    { "pageNumber": 1, "text": "Story text...", "sceneDescription": "Scene description for image gen...", "wordsOnPage": ["the", "cat"] }
  ],
  "allWordsUsed": ["the", "cat"],
  "missedWords": []
}
```

### Disposition Profile

```json
{
  "profileDate": "2026-03-29",
  "periodWeeks": 4,
  "curiosity": { "level": "growing", "narrative": "2-3 sentences...", "trend": "up" },
  "persistence": { "level": "steady", "narrative": "...", "trend": "stable" },
  "articulation": { "level": "emerging", "narrative": "...", "trend": "up" },
  "selfAwareness": { "level": "emerging", "narrative": "...", "trend": "stable" },
  "ownership": { "level": "not-yet-visible", "narrative": "...", "trend": "insufficient-data" },
  "celebration": "Warm, specific thing to celebrate",
  "nudge": "Gentle suggestion for next step",
  "parentNote": "Note to Shelly about what she's doing well"
}
```

### Conundrum

```json
{
  "title": "The Neighborhood Garden",
  "scenario": "2-3 paragraphs, readable by 6-year-old...",
  "question": "What should they do?",
  "angles": ["Perspective 1", "Perspective 2", "Perspective 3"],
  "lincolnPrompt": "Deeper thinking prompt for Lincoln",
  "londonPrompt": "Simpler prompt for London",
  "virtueConnection": "How this connects to the week's virtue",
  "subjectConnection": "How this connects to what they're studying"
}
```

### Weekly Focus

```json
{
  "theme": "Bridges That Connect",
  "virtue": "Faithfulness",
  "scriptureRef": "Proverbs 3:5-6",
  "scriptureText": "Trust in the Lord...",
  "heartQuestion": "What does it mean to be faithful?",
  "formationPrompt": "Short family discussion starter",
  "conundrum": {
    "title": "The Bridge Builder's Choice",
    "scenario": "Stonebridge scenario with 2-3 recurring characters...",
    "question": "What should they do?",
    "angles": ["...", "...", "..."],
    "lincolnPrompt": "Engineering angle...",
    "londonPrompt": "Story/drawing angle...",
    "readingTieIn": "Connected to the week's read-aloud",
    "mathContext": "Word problem for 10-year-old tied to theme",
    "londonDrawingPrompt": "Drawing activity for London",
    "dadLabSuggestion": "Hands-on experiment with household materials"
  }
}
```

---

## 6. AI Guardrails

### Charter Injection

Every task that includes the `charter` slice gets the CHARTER_PREAMBLE injected as the first section of the system prompt. This ensures all AI responses align with family values:

- **Formation first**: character and virtue before academics
- **Both kids count**: Lincoln (10, neurodivergent) and London (6, story-driven)
- **Narration counts**: oral evidence is first-class, especially for Lincoln
- **Small artifacts > perfect documentation**
- **No heroics**: simple routines, minimum viable days are real school
- **Split-block scheduling**: Shelly's attention is the primary resource

### Safety Rules

- **No-shame rule**: Quest encouragement is "shown after a wrong answer — make it helpful and kind, never shaming"
- **No images in questions**: Quest questions are text-only multiple choice — NEVER reference images or illustrations
- **Answer matching**: `correctAnswer` must exactly match one option string
- **Charter alignment**: All AI-generated content must be reviewable against family values
- **No API keys in client**: All AI calls route through Cloud Functions

### Cost Controls

- Token usage logged to `families/{familyId}/aiUsage` for every call
- Model selection by complexity (Haiku for routine tasks, Sonnet for reasoning)
- Plan responses capped at 6000 tokens
- Context slices are task-specific (lighter tasks get less context = fewer input tokens)

### Feature Flags

There is one AI feature flag — `ai_planning` — and it is **enabled by default** (`DEFAULT_ENABLED_FLAGS` in `src/core/ai/featureFlags.ts`), so the AI planner path is on unless a user turns it off. Local logic stays as fallback: the planner-chat has local draft plan generation that works without AI.
