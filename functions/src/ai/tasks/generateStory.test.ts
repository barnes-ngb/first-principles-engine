import { describe, it, expect } from "vitest";
import {
  normalizeCustomStoryTheme,
  resolveThemeGuidance,
  reconcilePagesFromStory,
  describeStoryStop,
  parseStoryForReadability,
  mergeFixedStory,
  hardWordsByPage,
  shouldKeepFixedStory,
  toReadabilityInfo,
  CUSTOM_STORY_THEME_MAX_LENGTH,
  MAX_TOKENS_STOP_REASON,
  MAX_REPORTED_HARD_WORDS,
} from "./generateStory.js";
import type {
  StoryReadabilityReport,
  PageReadability,
} from "../storyDecodability.js";

// ── Helpers ──────────────────────────────────────────────────────

function makeReport(overrides: Partial<StoryReadabilityReport> = {}): StoryReadabilityReport {
  return {
    phonicsLevel: 3,
    levelSource: "assessed",
    passed: false,
    pages: [],
    hardWords: [],
    distinctHardWords: [],
    totalTokens: 100,
    totalHardWords: 5,
    totalHardOccurrences: 8,
    tolerance: { maxPerPage: 3, maxRatio: 0.15 },
    ...overrides,
  };
}

function makePage(pageNumber: number, hardWords: string[], tokenCount = 20): PageReadability {
  return {
    pageNumber,
    hardWords: hardWords.map((word) => ({ word, minLevel: 5 })),
    tokenCount,
    hardOccurrences: hardWords.length,
  };
}

// ── normalizeCustomStoryTheme ────────────────────────────────────

describe("normalizeCustomStoryTheme", () => {
  it("returns empty for non-string inputs", () => {
    expect(normalizeCustomStoryTheme(undefined)).toBe("");
    expect(normalizeCustomStoryTheme(null)).toBe("");
    expect(normalizeCustomStoryTheme(42)).toBe("");
    expect(normalizeCustomStoryTheme({})).toBe("");
    expect(normalizeCustomStoryTheme(true)).toBe("");
  });

  it("returns empty for whitespace-only input", () => {
    expect(normalizeCustomStoryTheme("   ")).toBe("");
    expect(normalizeCustomStoryTheme("\n\t  ")).toBe("");
  });

  it("collapses internal whitespace", () => {
    expect(normalizeCustomStoryTheme("a   spooky   forest")).toBe("a spooky forest");
    expect(normalizeCustomStoryTheme("line\none")).toBe("line one");
  });

  it("trims leading and trailing whitespace", () => {
    expect(normalizeCustomStoryTheme("  hello world  ")).toBe("hello world");
  });

  it("caps at CUSTOM_STORY_THEME_MAX_LENGTH", () => {
    const long = "a".repeat(CUSTOM_STORY_THEME_MAX_LENGTH + 50);
    expect(normalizeCustomStoryTheme(long).length).toBe(CUSTOM_STORY_THEME_MAX_LENGTH);
  });

  it("trims after slicing so a trailing space from slice is removed", () => {
    const str = "x".repeat(CUSTOM_STORY_THEME_MAX_LENGTH - 1) + " y";
    const result = normalizeCustomStoryTheme(str);
    expect(result.endsWith(" ")).toBe(false);
  });
});

// ── resolveThemeGuidance ────────────────────────────────────────

describe("resolveThemeGuidance", () => {
  it("returns undefined when no theme and no custom note", () => {
    expect(resolveThemeGuidance(undefined)).toBeUndefined();
    expect(resolveThemeGuidance(undefined, "")).toBeUndefined();
    expect(resolveThemeGuidance(undefined, null)).toBeUndefined();
  });

  it("returns preset when themeId is recognised and no custom note", () => {
    const result = resolveThemeGuidance("adventure");
    expect(result).toBeDefined();
    expect(result).toHaveProperty("storyTone");
    expect(result).toHaveProperty("storyWorldDescription");
  });

  it("returns undefined for unrecognised themeId with no custom note", () => {
    expect(resolveThemeGuidance("nonexistent_theme")).toBeUndefined();
  });

  it("custom note wins over preset theme", () => {
    const result = resolveThemeGuidance("adventure", "a spooky forest");
    expect(result).toEqual({ customNote: "a spooky forest" });
  });

  it("custom note wins even when themeId is undefined", () => {
    const result = resolveThemeGuidance(undefined, "pirates on a ship");
    expect(result).toEqual({ customNote: "pirates on a ship" });
  });

  it("whitespace-only custom note does not win", () => {
    const result = resolveThemeGuidance("animals", "   ");
    expect(result).toHaveProperty("storyTone");
  });
});

// ── reconcilePagesFromStory ─────────────────────────────────────

describe("reconcilePagesFromStory", () => {
  it("returns reconciliation for a valid story JSON", () => {
    const story = JSON.stringify({
      title: "Test",
      pages: [{ text: "p1" }, { text: "p2" }, { text: "p3" }],
    });
    const result = reconcilePagesFromStory(3, story);
    expect(result).not.toBeNull();
    expect(result!.target).toBe(3);
    expect(result!.actual).toBe(3);
    expect(result!.delta).toBe(0);
  });

  it("returns null for unparseable text", () => {
    expect(reconcilePagesFromStory(3, "not json")).toBeNull();
    expect(reconcilePagesFromStory(3, "")).toBeNull();
  });

  it("returns null when pages is not an array", () => {
    const story = JSON.stringify({ title: "Test", pages: "not array" });
    expect(reconcilePagesFromStory(3, story)).toBeNull();
  });

  it("strips markdown code fences", () => {
    const story = "```json\n" + JSON.stringify({ pages: [{ text: "p1" }] }) + "\n```";
    const result = reconcilePagesFromStory(1, story);
    expect(result).not.toBeNull();
    expect(result!.actual).toBe(1);
  });

  it("reports page count delta", () => {
    const story = JSON.stringify({ pages: [{}, {}, {}, {}, {}] });
    const result = reconcilePagesFromStory(3, story);
    expect(result!.delta).toBe(2);
  });
});

// ── describeStoryStop ───────────────────────────────────────────

describe("describeStoryStop", () => {
  it("clean stop (end_turn, text present) → no flags, empty note", () => {
    const result = describeStoryStop("end_turn", "some story text", 500);
    expect(result.cutShort).toBe(false);
    expect(result.noVisibleText).toBe(false);
    expect(result.note).toBe("");
  });

  it("max_tokens with text → cutShort true, noVisibleText false", () => {
    const result = describeStoryStop(MAX_TOKENS_STOP_REASON, "partial story...", 2000);
    expect(result.cutShort).toBe(true);
    expect(result.noVisibleText).toBe(false);
    expect(result.note).toContain("output budget exhausted");
    expect(result.note).toContain("2000 output/thinking tokens");
  });

  it("max_tokens with no text → both flags true (FEAT-77/78 shape)", () => {
    const result = describeStoryStop(MAX_TOKENS_STOP_REASON, "", 1500);
    expect(result.cutShort).toBe(true);
    expect(result.noVisibleText).toBe(true);
    expect(result.note).toContain("FEAT-77/78");
    expect(result.note).toContain("reasoning consumed the whole budget");
  });

  it("non-max_tokens stop with no text → noVisibleText only", () => {
    const result = describeStoryStop("end_turn", "   ", 100);
    expect(result.cutShort).toBe(false);
    expect(result.noVisibleText).toBe(true);
    expect(result.note).toContain("no visible text");
    expect(result.note).not.toContain(MAX_TOKENS_STOP_REASON);
  });

  it("undefined stop_reason with no text", () => {
    const result = describeStoryStop(undefined, "", 0);
    expect(result.noVisibleText).toBe(true);
    expect(result.note).toContain("unknown");
  });
});

// ── parseStoryForReadability ────────────────────────────────────

describe("parseStoryForReadability", () => {
  it("parses a valid story with title and pages", () => {
    const raw = JSON.stringify({
      title: "My Story",
      pages: [{ pageNumber: 1, text: "Page one." }],
    });
    const result = parseStoryForReadability(raw);
    expect(result).not.toBeNull();
    expect(result!.title).toBe("My Story");
    expect(result!.pages).toHaveLength(1);
  });

  it("preserves the raw object including extra fields", () => {
    const raw = JSON.stringify({
      title: "Test",
      pages: [{ text: "p1" }],
      allWordsUsed: true,
      missedWords: ["cat"],
    });
    const result = parseStoryForReadability(raw);
    expect(result).not.toBeNull();
    expect(result!.raw.allWordsUsed).toBe(true);
    expect(result!.raw.missedWords).toEqual(["cat"]);
  });

  it("returns null for empty pages array", () => {
    const raw = JSON.stringify({ title: "Test", pages: [] });
    expect(parseStoryForReadability(raw)).toBeNull();
  });

  it("returns null for missing pages", () => {
    const raw = JSON.stringify({ title: "Test" });
    expect(parseStoryForReadability(raw)).toBeNull();
  });

  it("returns null for unparseable text", () => {
    expect(parseStoryForReadability("not json at all")).toBeNull();
  });

  it("handles markdown-fenced JSON (via sanitizeAndParseJson)", () => {
    const raw = "```json\n" + JSON.stringify({
      title: "Fenced",
      pages: [{ text: "p1" }],
    }) + "\n```";
    const result = parseStoryForReadability(raw);
    expect(result).not.toBeNull();
    expect(result!.title).toBe("Fenced");
  });

  it("defaults title to empty string when missing", () => {
    const raw = JSON.stringify({ pages: [{ text: "p1" }] });
    const result = parseStoryForReadability(raw);
    expect(result).not.toBeNull();
    expect(result!.title).toBe("");
  });

  it("defaults title to empty when title is not a string", () => {
    const raw = JSON.stringify({ title: 42, pages: [{ text: "p1" }] });
    const result = parseStoryForReadability(raw);
    expect(result!.title).toBe("");
  });
});

// ── mergeFixedStory ─────────────────────────────────────────────

describe("mergeFixedStory", () => {
  it("fixed fields win over original", () => {
    const original = { title: "Old", pages: [{ text: "old" }], missedWords: ["cat"] };
    const fixed = { title: "New", pages: [{ text: "new" }] };
    const merged = mergeFixedStory(original, fixed);
    expect(merged.title).toBe("New");
    expect(merged.pages).toEqual([{ text: "new" }]);
  });

  it("restores fields the fix dropped", () => {
    const original = { title: "T", pages: [], missedWords: ["cat"], allWordsUsed: true };
    const fixed = { title: "T", pages: [] };
    const merged = mergeFixedStory(original, fixed);
    expect(merged.missedWords).toEqual(["cat"]);
    expect(merged.allWordsUsed).toBe(true);
  });

  it("never takes pages from original", () => {
    const original = { pages: [{ text: "old p1" }, { text: "old p2" }] };
    const fixed = { pages: [{ text: "new p1" }] };
    const merged = mergeFixedStory(original, fixed);
    expect(merged.pages).toEqual([{ text: "new p1" }]);
  });

  it("does not overwrite fixed undefined values with original values", () => {
    const original = { title: "Old", extra: "keep" };
    const fixed = { title: "New", extra: undefined as unknown };
    const merged = mergeFixedStory(original, fixed);
    expect(merged.extra).toBe("keep");
  });
});

// ── hardWordsByPage ─────────────────────────────────────────────

describe("hardWordsByPage", () => {
  it("groups hard words by page, skipping clean pages", () => {
    const report = makeReport({
      pages: [
        makePage(1, ["castle", "journey"]),
        makePage(2, []),
        makePage(3, ["dragon"]),
      ],
    });
    const result = hardWordsByPage(report);
    expect(result).toEqual([
      { page: 1, words: ["castle", "journey"] },
      { page: 3, words: ["dragon"] },
    ]);
  });

  it("returns empty array when no pages have hard words", () => {
    const report = makeReport({
      pages: [makePage(1, []), makePage(2, [])],
    });
    expect(hardWordsByPage(report)).toEqual([]);
  });

  it("returns empty array for a report with no pages", () => {
    const report = makeReport({ pages: [] });
    expect(hardWordsByPage(report)).toEqual([]);
  });
});

// ── shouldKeepFixedStory ────────────────────────────────────────

describe("shouldKeepFixedStory", () => {
  it("returns false when fixed is null", () => {
    const original = makeReport();
    expect(shouldKeepFixedStory(original, null, 5, 5)).toBe(false);
  });

  it("returns false when page counts differ", () => {
    const original = makeReport({ passed: false, totalHardWords: 5 });
    const fixed = makeReport({ passed: true, totalHardWords: 0 });
    expect(shouldKeepFixedStory(original, fixed, 5, 4)).toBe(false);
  });

  it("returns true when fixed passes tolerance", () => {
    const original = makeReport({ passed: false, totalHardWords: 5 });
    const fixed = makeReport({ passed: true, totalHardWords: 1 });
    expect(shouldKeepFixedStory(original, fixed, 5, 5)).toBe(true);
  });

  it("returns false when fixed has same or more hard words and did not pass", () => {
    const original = makeReport({ passed: false, totalHardWords: 5, totalHardOccurrences: 8, totalTokens: 100 });
    const fixed = makeReport({ passed: false, totalHardWords: 5, totalHardOccurrences: 8, totalTokens: 100 });
    expect(shouldKeepFixedStory(original, fixed, 5, 5)).toBe(false);
  });

  it("returns false when fix increased hard-word density", () => {
    const original = makeReport({
      passed: false,
      totalHardWords: 6,
      totalHardOccurrences: 6,
      totalTokens: 100,
      pages: [makePage(1, ["a", "b", "c"]), makePage(2, ["d", "e", "f"])],
    });
    const fixed = makeReport({
      passed: false,
      totalHardWords: 4,
      totalHardOccurrences: 20,
      totalTokens: 100,
      pages: [makePage(1, ["a", "b"]), makePage(2, ["c", "d"])],
    });
    expect(shouldKeepFixedStory(original, fixed, 2, 2)).toBe(false);
  });

  it("returns false when worst page got worse", () => {
    const original = makeReport({
      passed: false,
      totalHardWords: 6,
      totalHardOccurrences: 6,
      totalTokens: 200,
      pages: [makePage(1, ["a", "b"]), makePage(2, ["c", "d", "e", "f"])],
    });
    const fixed = makeReport({
      passed: false,
      totalHardWords: 5,
      totalHardOccurrences: 5,
      totalTokens: 200,
      pages: [makePage(1, []), makePage(2, ["x", "y", "z", "w", "v"])],
    });
    expect(shouldKeepFixedStory(original, fixed, 2, 2)).toBe(false);
  });

  it("returns true when fix improved across all dimensions without passing", () => {
    const original = makeReport({
      passed: false,
      totalHardWords: 8,
      totalHardOccurrences: 10,
      totalTokens: 100,
      pages: [makePage(1, ["a", "b", "c", "d"]), makePage(2, ["e", "f", "g", "h"])],
    });
    const fixed = makeReport({
      passed: false,
      totalHardWords: 3,
      totalHardOccurrences: 3,
      totalTokens: 100,
      pages: [makePage(1, ["a"]), makePage(2, ["b", "c"])],
    });
    expect(shouldKeepFixedStory(original, fixed, 2, 2)).toBe(true);
  });
});

// ── toReadabilityInfo ───────────────────────────────────────────

describe("toReadabilityInfo", () => {
  it("maps report fields correctly", () => {
    const report = makeReport({
      phonicsLevel: 4,
      levelSource: "age",
      passed: true,
      hardWords: [{ page: 1, word: "castle", minLevel: 6 }],
      distinctHardWords: ["castle"],
    });
    const info = toReadabilityInfo(report, false, 1);
    expect(info.phonicsLevel).toBe(4);
    expect(info.levelSource).toBe("age");
    expect(info.passed).toBe(true);
    expect(info.hardWords).toEqual([{ page: 1, word: "castle" }]);
    expect(info.hardWordCount).toBe(1);
    expect(info.revised).toBe(false);
    expect(info.stretch).toBe(1);
  });

  it("caps hardWords at MAX_REPORTED_HARD_WORDS", () => {
    const manyWords = Array.from({ length: 20 }, (_, i) => ({
      page: i + 1,
      word: `word${i}`,
      minLevel: 5,
    }));
    const report = makeReport({
      hardWords: manyWords,
      distinctHardWords: manyWords.map((w) => w.word),
    });
    const info = toReadabilityInfo(report, true);
    expect(info.hardWords).toHaveLength(MAX_REPORTED_HARD_WORDS);
    expect(info.hardWordCount).toBe(20);
  });

  it("strips minLevel from reported hard words", () => {
    const report = makeReport({
      hardWords: [{ page: 1, word: "castle", minLevel: 6 }],
      distinctHardWords: ["castle"],
    });
    const info = toReadabilityInfo(report, false);
    expect(info.hardWords[0]).toEqual({ page: 1, word: "castle" });
    expect((info.hardWords[0] as Record<string, unknown>).minLevel).toBeUndefined();
  });

  it("defaults stretch to 0 when omitted", () => {
    const report = makeReport();
    const info = toReadabilityInfo(report, false);
    expect(info.stretch).toBe(0);
  });

  it("normalizes invalid stretch values", () => {
    const report = makeReport();
    expect(toReadabilityInfo(report, false, -1).stretch).toBe(0);
    expect(toReadabilityInfo(report, false, 5).stretch).toBe(2);
  });
});
