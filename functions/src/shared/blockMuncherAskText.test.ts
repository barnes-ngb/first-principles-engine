import { describe, expect, it } from "vitest";

import {
  ASK_MESSAGES,
  PUBLIC_LINE_MAX,
  PUBLIC_PROBLEM_LINES,
  PublicTextProblem,
  checkPublicLine,
  normalizeDenyTerms,
  normalizePublicLine,
} from "./blockMuncherAskText.js";

const problem = (text: unknown, deny: string[] = []): string | null => {
  const v = checkPublicLine(text, deny);
  return v.ok ? null : v.problem;
};

describe("public lines: an allow-list, never an echo", () => {
  it("accepts plain words and simple punctuation", () => {
    for (const ok of [
      "Make the blocks fall faster.",
      "I want a purple block, please!",
      "It’s fun to have 8 purple blocks.",
      "It's fun: more levels (three more).",
      "Can the snake be slower?",
    ]) {
      expect(checkPublicLine(ok)).toEqual({ ok: true, text: ok });
    }
  });

  it("refuses contact details", () => {
    for (const bad of [
      "email kid@example.com",
      "go to www.example",
      "visit http://example",
      "see example.com now",
      "call me tonight",
      "my phone is nice",
      "my discord name is it",
      "1234567 is the number",
    ]) {
      expect(problem(bad)).toBe(PublicTextProblem.Contact);
    }
  });

  it("refuses personal markers", () => {
    for (const bad of [
      "my name is Sam",
      "I am 7 years old",
      "I'm 8 and like it",
      "I’m 8 and like it",
      "I live near the park",
      "my school is close",
      "my mom helps me",
      "12 Main Street is home",
    ]) {
      expect(problem(bad)).toBe(PublicTextProblem.Personal);
    }
  });

  it("refuses the known children's names, spaced out or disguised, and the grant's terms", () => {
    expect(problem("Lincoln wants it")).toBe(PublicTextProblem.Name);
    expect(problem("L i n c o l n wants it")).toBe(PublicTextProblem.Name);
    expect(problem("L1nc0ln wants it")).toBe(PublicTextProblem.Name);
    expect(problem("London wants it")).toBe(PublicTextProblem.Name);
    expect(problem("Zebediah wants it")).toBeNull();
    expect(problem("Zebediah wants it", ["ZEBEDIAH"])).toBe(PublicTextProblem.Name);
    // Short terms match whole words only, so they do not wreck ordinary words.
    expect(problem("Make the cat jump higher", ["cat"])).toBe(PublicTextProblem.Name);
    expect(problem("Make the category jump higher", ["cat"])).toBeNull();
  });

  it("refuses unsupported shapes: markdown, html, mentions, references, emoji, look-alikes, controls", () => {
    for (const bad of [
      "make **bold** blocks",
      "<script>x</script> blocks",
      "thanks #12 for it",
      "nice game 😀 please",
      "Ｐlay it faster please",
      "make​it faster please",
      "a `code` block please",
      "line one\nline two",
      "pipe | table please",
    ]) {
      expect(problem(bad)).not.toBeNull();
    }
    expect(problem("make   it   faster")).toBe(PublicTextProblem.Shape);
    expect(problem("  make it faster please")).toBe(PublicTextProblem.Shape);
    expect(problem(42)).toBe(PublicTextProblem.Shape);
    expect(problem(undefined)).toBe(PublicTextProblem.Shape);
  });

  it("enforces length, and a line must say something", () => {
    expect(problem("")).toBe(PublicTextProblem.Empty);
    expect(problem("   ")).toBe(PublicTextProblem.Empty);
    expect(problem("ab")).toBe(PublicTextProblem.TooShort);
    expect(problem("a".repeat(PUBLIC_LINE_MAX + 1))).toBe(PublicTextProblem.TooLong);
    expect(problem("a".repeat(PUBLIC_LINE_MAX))).toBeNull();
  });

  it("gives every problem a fixed sentence that never contains the text", () => {
    for (const p of Object.values(PublicTextProblem)) {
      expect(PUBLIC_PROBLEM_LINES[p].length).toBeGreaterThan(10);
    }
    for (const line of [...Object.values(PUBLIC_PROBLEM_LINES), ...Object.values(ASK_MESSAGES)]) {
      expect(line).not.toMatch(/\$\{|undefined|\[object/);
    }
  });

  it("normalises once: the confirmed line equals its own normal form", () => {
    expect(normalizePublicLine("  make   it\tfaster ")).toBe("make it faster");
    const v = checkPublicLine("make it faster");
    expect(v.ok && normalizePublicLine(v.text) === v.text).toBe(true);
  });

  it("cleans deny terms to letters, caps them and drops junk", () => {
    expect(normalizeDenyTerms(["Sam!", "ab", 7, "x".repeat(40), "Sam"])).toEqual(["sam"]);
    expect(normalizeDenyTerms("not an array")).toEqual([]);
  });
});
