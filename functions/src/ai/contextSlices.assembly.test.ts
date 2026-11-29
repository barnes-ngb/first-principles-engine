import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildContextForTask,
  CHARTER_PREAMBLE,
  TASK_CONTEXT,
} from "./contextSlices.js";
import type { SliceContext } from "./contextSlices.js";

/**
 * buildContextForTask — assembly behaviour that the per-task TASK_CONTEXT
 * registry tests do not reach: the unknown-task fallback, a missing skill
 * snapshot, and a Firestore failure in one or every slice.
 */

/** A db whose every access is recorded and returns an empty result. */
function makeEmptyDb() {
  const touched: string[] = [];
  const emptySnap = {
    docs: [],
    forEach: () => {},
    empty: true,
    size: 0,
    exists: false,
    data: () => undefined,
  };
  const query: unknown = new Proxy(
    {},
    {
      get(_t, prop) {
        if (typeof prop === "symbol" || prop === "then") return undefined;
        if (prop === "get") return async () => emptySnap;
        return () => query;
      },
    },
  );
  const db = {
    doc: (path: string) => {
      touched.push(`doc:${path}`);
      return { get: async () => emptySnap };
    },
    collection: (path: string) => {
      touched.push(`collection:${path}`);
      return query;
    },
  } as unknown as SliceContext["db"];
  return { db, touched };
}

/** A db whose every read rejects — an outage or a permission change. */
function makeFailingDb(): SliceContext["db"] {
  const failing: unknown = new Proxy(
    {},
    {
      get(_t, prop) {
        if (typeof prop === "symbol" || prop === "then") return undefined;
        if (prop === "get") return async () => {
          throw new Error("unavailable");
        };
        return () => failing;
      },
    },
  );
  return {
    doc: () => failing,
    collection: () => failing,
  } as unknown as SliceContext["db"];
}

function ctx(db: SliceContext["db"], snapshotData?: SliceContext["snapshotData"]): SliceContext {
  return {
    db,
    familyId: "fam-1",
    childId: "lincoln",
    childData: { name: "Lincoln", grade: "3rd" },
    snapshotData,
  };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("buildContextForTask — chat and the unknown-task fallback", () => {
  it("chat yields exactly the charter then the child profile, and reads nothing", async () => {
    const { db, touched } = makeEmptyDb();
    const sections = await buildContextForTask("chat", ctx(db));

    expect(sections).toHaveLength(2);
    expect(sections[0]).toBe(CHARTER_PREAMBLE);
    expect(sections[1]).toContain("Name: Lincoln");
    expect(touched).toEqual([]);
  });

  it("a task type not in TASK_CONTEXT falls back to the chat slices", async () => {
    expect(TASK_CONTEXT["notARealTask"]).toBeUndefined();
    const { db, touched } = makeEmptyDb();

    const fallback = await buildContextForTask("notARealTask", ctx(db));
    const chat = await buildContextForTask("chat", ctx(makeEmptyDb().db));

    expect(fallback).toEqual(chat);
    expect(touched).toEqual([]);
  });
});

describe("buildContextForTask — child profile with and without a snapshot", () => {
  it("still renders the profile when the snapshot is missing", async () => {
    const sections = await buildContextForTask("chat", ctx(makeEmptyDb().db, undefined));
    expect(sections[1]).toContain("Name: Lincoln");
    expect(sections[1]).toContain("3rd");
  });

  it("folds the snapshot's priority skills into the profile when present", async () => {
    const snapshotData = {
      prioritySkills: [{ tag: "phonics.cvc.short-o", label: "Short o CVC", level: "emerging" }],
      supports: [],
      stopRules: [],
    } as unknown as SliceContext["snapshotData"];
    const without = await buildContextForTask("chat", ctx(makeEmptyDb().db));
    const withSkills = await buildContextForTask("chat", ctx(makeEmptyDb().db, snapshotData));

    expect(withSkills[1]).not.toEqual(without[1]);
    expect(withSkills[1]).toContain("Short o CVC");
  });
});

describe("buildContextForTask — plan reads its slices", () => {
  it("issues Firestore reads for the plan slices and leads with charter + profile", async () => {
    const { db, touched } = makeEmptyDb();
    const sections = await buildContextForTask("plan", ctx(db));

    expect(TASK_CONTEXT.plan).toEqual(expect.arrayContaining(["charter", "childProfile"]));
    expect(sections[0]).toBe(CHARTER_PREAMBLE);
    expect(sections[1]).toContain("Name: Lincoln");
    expect(touched.length).toBeGreaterThan(0);
    expect(touched.every((p) => p.includes("families/fam-1"))).toBe(true);
  });
});

describe("buildContextForTask — Firestore failure is isolated per slice", () => {
  it("does not throw when every read fails, and keeps the static sections", async () => {
    const sections = await buildContextForTask("plan", ctx(makeFailingDb()));

    expect(sections[0]).toBe(CHARTER_PREAMBLE);
    expect(sections[1]).toContain("Name: Lincoln");
    // Every failure is logged, naming the slice that failed.
    const warned = warn.mock.calls.map((c) => String(c[0]));
    expect(warned.some((m) => m.startsWith("Failed to load context slice"))).toBe(true);
  });

  it("a failed slice contributes no section rather than an empty header", async () => {
    const sections = await buildContextForTask("plan", ctx(makeFailingDb()));
    const joined = sections.join("\n\n");
    const failedSlices = warn.mock.calls
      .map((c) => /context slice "([^"]+)"/.exec(String(c[0]))?.[1])
      .filter((s): s is string => Boolean(s));

    // These three format a header even from an EMPTY result ("No curriculum
    // data available.", "No weekly plan set yet.", a zero total) — so a FAILED
    // read must not be rendered as an empty one.
    expect(failedSlices).toEqual(
      expect.arrayContaining(["workbookPaces", "weekFocus", "hoursProgress"]),
    );
    expect(joined).not.toContain("CURRICULUM COVERAGE:");
    expect(joined).not.toContain("THIS WEEK:");
    expect(joined).not.toContain("HOURS LOGGED");
    // Only the two static sections survive a total outage.
    expect(sections).toHaveLength(2);
  });

  it("an empty (not failed) read still renders the empty-state headers", async () => {
    // Positive control for the test above: the headers ARE produced from an
    // empty result, so their absence there is about the failure.
    const sections = await buildContextForTask("plan", ctx(makeEmptyDb().db));
    const joined = sections.join("\n\n");
    expect(joined).toContain("THIS WEEK:");
    expect(joined).toContain("HOURS LOGGED");
  });

  it("a failing quest assembly resolves too (cross-task)", async () => {
    await expect(buildContextForTask("quest", ctx(makeFailingDb()))).resolves.toEqual(
      expect.arrayContaining([CHARTER_PREAMBLE]),
    );
  });
});
