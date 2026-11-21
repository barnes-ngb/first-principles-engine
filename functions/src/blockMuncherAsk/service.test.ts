import { describe, expect, it } from "vitest";

import { LEASE_MS, ROLLING_WEEK_MS, WEEKLY_ADMISSIONS } from "./config.js";
import {
  TEST_CONFIG,
  commitOf,
  createFakeDb,
  createFakeGitHub,
  deviceCredential,
  publishResult,
  seedGrant,
  type FakeDb,
  type FakeGitHub,
} from "./testKit.js";
import { grantPath, ownerPath, REQUESTS } from "./records.js";
import { hashCode, ownerIdFor } from "./ids.js";
import { handleAsk, type AskResponse, type AskView, type Deps } from "./service.js";

// ── A small world ───────────────────────────────────────────────────────────

const FAMILY = "family-uid-1";
const CHILD = "child-a";
const WANT = "Make the blocks fall faster.";
const HOW = "The blocks move faster when I play.";

let codeSeq = 0;
const rid = (n: number): string => n.toString(16).padStart(32, "0");

function makeWorld() {
  const clock = { t: Date.UTC(2026, 10, 21, 12, 0, 0) };
  const now = () => clock.t;
  let seq = 0;
  const db: FakeDb = createFakeDb();
  const gh: FakeGitHub = createFakeGitHub(TEST_CONFIG, now);
  const deps: Deps = {
    db,
    gh,
    config: TEST_CONFIG,
    now,
    newMarker: () => `bmask-${(++seq).toString(16).padStart(24, "0")}`,
  };
  return { clock, db, gh, deps, advance: (ms: number) => void (clock.t += ms) };
}
type World = ReturnType<typeof makeWorld>;

interface Enrolment {
  uid: string;
  childId: string;
  grantId: string;
  device: string;
  code: string;
}

async function enroll(
  w: World,
  opts: { uid?: string; childId?: string; device?: number; denyTerms?: string[]; expiresInMs?: number } = {},
): Promise<Enrolment> {
  codeSeq += 1;
  const uid = opts.uid ?? FAMILY;
  const childId = opts.childId ?? CHILD;
  const code = `enrol-code-${"k".repeat(30)}-${codeSeq}`;
  const grantId = seedGrant(w.db, {
    code,
    familyId: uid,
    childId,
    expiresAtMs: w.deps.now() + (opts.expiresInMs ?? 30 * 24 * 3_600_000),
    denyTerms: opts.denyTerms,
  });
  const device = deviceCredential(opts.device ?? codeSeq);
  const res = await handleAsk(w.deps, uid, { action: "redeem", code, childId, deviceCredential: device });
  expect(res.ok).toBe(true);
  return { uid, childId, grantId, device, code };
}

const call = (w: World, e: Enrolment, action: string, extra: Record<string, unknown> = {}): Promise<AskResponse> =>
  handleAsk(w.deps, e.uid, { action, grantId: e.grantId, deviceCredential: e.device, ...extra });

const submit = (
  w: World,
  e: Enrolment,
  n: number,
  over: Record<string, unknown> = {},
): Promise<AskResponse> =>
  call(w, e, "submit", {
    requestId: rid(n),
    want: "make it faster",
    how: "I will play it",
    publicWant: WANT,
    publicHow: HOW,
    ...over,
  });

function okView(res: AskResponse): AskView {
  if (!res.ok || !res.view) throw new Error(`expected a view, got ${JSON.stringify(res)}`);
  return res.view;
}

/** The workflow finishing: label seen, result comment, PR and binary published. */
function finishBuild(w: World, issue: number, pr: number, n: number): string {
  return publishResult(w.gh, { issue, pr, commit: commitOf(n) });
}

describe("enrolment: operator grants, one-use, device-bound", () => {
  it("redeems once, and the SAME device may repeat it after an ambiguous answer", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const again = await handleAsk(w.deps, e.uid, {
      action: "redeem",
      code: e.code,
      childId: e.childId,
      deviceCredential: e.device,
    });
    expect(again.ok).toBe(true);
    expect(again.ok && again.enrollment?.grantId).toBe(e.grantId);
  });

  it("refuses a different device, family, child, or an expired/unknown code", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const base = { action: "redeem", code: e.code, childId: e.childId, deviceCredential: e.device };
    expect((await handleAsk(w.deps, e.uid, { ...base, deviceCredential: deviceCredential(999) })).ok).toBe(false);
    expect((await handleAsk(w.deps, "someone-else", base)).ok).toBe(false);
    expect((await handleAsk(w.deps, e.uid, { ...base, childId: "child-b" })).ok).toBe(false);
    expect((await handleAsk(w.deps, e.uid, { ...base, code: `unknown-${"z".repeat(40)}` })).ok).toBe(false);

    const fresh = makeWorld();
    const code = `short-lived-${"q".repeat(30)}`;
    seedGrant(fresh.db, { code, familyId: FAMILY, childId: CHILD, expiresAtMs: fresh.deps.now() + 1000 });
    fresh.advance(2000);
    const late = await handleAsk(fresh.deps, FAMILY, {
      action: "redeem",
      code,
      childId: CHILD,
      deviceCredential: deviceCredential(1),
    });
    expect(late.ok).toBe(false);
  });

  it("denies every operation for a forged family, a wrong device, a revoked or expired grant", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const forged = await handleAsk(w.deps, "another-family", {
      action: "load",
      grantId: e.grantId,
      deviceCredential: e.device,
    });
    expect(forged).toMatchObject({ ok: false, code: "denied" });
    const wrongDevice = await handleAsk(w.deps, e.uid, {
      action: "load",
      grantId: e.grantId,
      deviceCredential: deviceCredential(12345),
    });
    expect(wrongDevice).toMatchObject({ ok: false, code: "denied" });

    expect((await call(w, e, "load")).ok).toBe(true);
    // The operator's revoke path: stamp revokedAtMs on the grant.
    const grant = w.db.peek(grantPath(e.grantId)) as Record<string, unknown>;
    w.db.seed(grantPath(e.grantId), { ...grant, revokedAtMs: w.deps.now() });
    expect(await call(w, e, "load")).toMatchObject({ ok: false, code: "denied" });
    expect(await submit(w, e, 1)).toMatchObject({ ok: false, code: "denied" });
    expect(await call(w, e, "status", { requestId: rid(1) })).toMatchObject({ ok: false, code: "denied" });
    expect(await call(w, e, "retry", { requestId: rid(1) })).toMatchObject({ ok: false, code: "denied" });
    expect(w.gh.calls.createIssue ?? 0).toBe(0);

    const w2 = makeWorld();
    const e2 = await enroll(w2, { expiresInMs: 5000 });
    w2.advance(6000);
    expect(await call(w2, e2, "load")).toMatchObject({ ok: false, code: "denied" });
  });

  it("derives the owner from the grant: another child's request id is a different document", async () => {
    const w = makeWorld();
    const a = await enroll(w, { childId: "child-a" });
    const b = await enroll(w, { childId: "child-b" });
    await submit(w, a, 1);
    // B guesses A's request id: not found, and nothing of A's comes back.
    const probe = await call(w, b, "status", { requestId: rid(1) });
    expect(probe).toMatchObject({ ok: false, code: "not-found" });
    expect(JSON.stringify(probe)).not.toContain(WANT);
    // And B cannot retry it into a send either.
    expect(await call(w, b, "retry", { requestId: rid(1) })).toMatchObject({ ok: false, code: "not-found" });
    expect(w.gh.calls.createIssue).toBe(1);
    expect(ownerIdFor(FAMILY, "child-a")).not.toBe(ownerIdFor(FAMILY, "child-b"));
  });
});

describe("the public line: the server is the authority", () => {
  it("refuses contact details, personal markers, name terms and odd shapes, creating nothing public", async () => {
    const w = makeWorld();
    const e = await enroll(w, { denyTerms: ["Zebediah"] });
    const bad: Array<[string, string]> = [
      ["email me at kid@example.com", "contact"],
      ["call 555 123 4567 please", "contact"],
      ["my name is a kid", "personal"],
      ["Lincoln wants it", "name"],
      ["Zebediah wants it", "name"],
      ["see [this](http://x) now", "shape"],
      ["<b>big</b> blocks please", "shape"],
    ];
    for (const [text] of bad) {
      const res = await submit(w, e, 1, { publicWant: text });
      expect(res).toMatchObject({ ok: false, code: "bad-request" });
    }
    const res = await submit(w, e, 1, { publicWant: "call 555 123 4567 please", publicHow: HOW });
    expect(!res.ok && res.problems).toEqual({ want: "contact" });
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
    expect(w.db.paths(REQUESTS)).toHaveLength(0);
  });

  it("refuses a line the tablet failed to normalise, instead of repairing it", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const res = await submit(w, e, 1, { publicWant: "make   it faster please" });
    expect(res).toMatchObject({ ok: false, code: "bad-request" });
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
  });

  it("files ONLY the two confirmed lines and the marker — never originals, ids, times or the family", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const res = await submit(w, e, 1, {
      want: "Lincoln here, my phone is 5551234567, make it faster",
      how: "private words",
    });
    expect(okView(res).state).toBe("building");
    const issue = [...w.gh.issues.values()][0];
    expect(issue.body).toBe(
      [
        "**What do you want to change?**",
        WANT,
        "",
        "**How will you know it worked?**",
        HOW,
        "",
        "Request: bmask-000000000000000000000001",
      ].join("\n"),
    );
    const everything = `${issue.title}\n${issue.body}`;
    for (const secret of [FAMILY, CHILD, rid(1), e.grantId, e.device, "Lincoln", "5551234567", "private words", "2026"]) {
      expect(everything).not.toContain(secret);
    }
    expect(issue.labels).toEqual(["kid-request"]);
  });

  it("keeps the originals privately and returns them on load, separate from the public lines", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const saved = okView(await call(w, e, "save", { requestId: rid(1), want: "my own words", how: "more of them" }));
    expect(saved.state).toBe("saved");
    const loaded = okView(await call(w, e, "load"));
    expect(loaded.originals).toEqual({ want: "my own words", how: "more of them" });
    expect(loaded.publicLines).toBeNull();
    expect(w.gh.calls.createIssue ?? 0).toBe(0);

    const sent = okView(await submit(w, e, 1, { want: "my own words", how: "more of them" }));
    expect(sent.originals).toEqual({ want: "my own words", how: "more of them" });
    expect(sent.publicLines).toEqual({ want: WANT, how: HOW });
  });
});

describe("one send, one issue, one label", () => {
  it("files exactly once and reaches Building", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const v = okView(await submit(w, e, 1));
    expect(v.state).toBe("building");
    expect(w.gh.calls.createIssue).toBe(1);
    expect(w.gh.calls.addLabel).toBe(1);
    expect(v.issueUrl).toBe("https://github.com/barnes-ngb/block-muncher/issues/101");
    expect(v.previewUrl).toBeNull();
  });

  it("a duplicate send, concurrent or later, never posts or labels twice", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const results = await Promise.all([submit(w, e, 1), submit(w, e, 1), submit(w, e, 1)]);
    expect(results.map((r) => r.ok)).toEqual([true, true, true]);
    expect(w.gh.calls.createIssue).toBe(1);
    expect(w.gh.calls.addLabel).toBe(1);
    expect(w.gh.issues.size).toBe(1);
    // A later explicit retry, and a later send: still the same single issue.
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("building");
    await submit(w, e, 1);
    expect(w.gh.calls.createIssue).toBe(1);
    expect(await submit(w, e, 1, { publicWant: "Something else entirely." })).toMatchObject({
      ok: false,
      code: "conflict",
    });
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("allows one active idea; a different one is busy until the first is finished", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    expect(await submit(w, e, 2)).toMatchObject({ ok: false, code: "busy" });
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("admits 15 new ideas per rolling week, then admits again once the week has rolled", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const owner = ownerIdFor(e.uid, e.childId);
    w.db.seed(ownerPath(owner), {
      schema: 1,
      familyId: e.uid,
      childId: e.childId,
      admits: Array.from({ length: WEEKLY_ADMISSIONS }, (_, i) => w.deps.now() - i * 1000),
      currentRequestId: null,
    });
    expect(await submit(w, e, 1)).toMatchObject({ ok: false, code: "quota" });
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
    w.advance(ROLLING_WEEK_MS + 60_000);
    expect(okView(await submit(w, e, 1)).state).toBe("building");
  });
});

describe("a lost issue answer", () => {
  it("is recovered from the marker on the bot's own issue, with no second POST", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-after";
    const first = okView(await submit(w, e, 1));
    expect(first.state).toBe("sending");
    expect(first.line).toMatch(/Checking/);
    expect(w.gh.calls.createIssue).toBe(1);

    // Inside the lease the first caller may still be mid-flight: nothing happens.
    const early = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(early.state).toBe("sending");
    expect(w.gh.calls.find ?? 0).toBe(0);

    // A restart later: found by marker, bound, labelled once.
    w.advance(LEASE_MS + 1000);
    const recovered = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(recovered.state).toBe("building");
    expect(recovered.issueUrl).toBe("https://github.com/barnes-ngb/block-muncher/issues/101");
    expect(w.gh.calls.createIssue).toBe(1);
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("fails closed on an absent or unreadable lookup: never a second POST, however often asked", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-before";
    w.gh.lookup = "absent";
    expect(okView(await submit(w, e, 1)).state).toBe("sending");
    for (const mode of ["absent", "unavailable"] as const) {
      w.gh.lookup = mode;
      w.advance(LEASE_MS + 20_000);
      const status = okView(await call(w, e, "status", { requestId: rid(1) }));
      const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
      expect(status.state).toBe("sending");
      expect(retried.state).toBe("sending");
      expect(retried.canSend).toBe(true); // "check again" — never "send again"
    }
    expect(w.gh.calls.createIssue).toBe(1);
    expect(w.gh.calls.addLabel ?? 0).toBe(0);
  });

  it("will not bind an issue that is not provably the one it filed", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-after";
    await submit(w, e, 1);
    const issue = [...w.gh.issues.values()][0];
    issue.body = `${issue.body}\n\nan extra line somebody added`;
    w.advance(LEASE_MS + 1000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("sent-failed");
    expect(w.gh.calls.addLabel ?? 0).toBe(0);
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("allows an explicit retry only when GitHub clearly refused the filing", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "definite";
    const failed = okView(await submit(w, e, 1));
    expect(failed.state).toBe("failed");
    expect(failed.canSend).toBe(true);
    expect(w.gh.issues.size).toBe(0);
    const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
    expect(retried.state).toBe("building");
    expect(w.gh.calls.createIssue).toBe(2);
    expect(w.gh.issues.size).toBe(1);
  });
});

describe("the one label", () => {
  it("reconciles a lost label answer from the issue and its history, and does not label again", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-after";
    const first = okView(await submit(w, e, 1));
    expect(first.state).toBe("sending");
    w.advance(LEASE_MS + 1000);
    const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
    expect(retried.state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("recognises a label the workflow already took off again, from the history", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-after";
    await submit(w, e, 1);
    const issue = [...w.gh.issues.values()][0];
    issue.labels = []; // the workflow consumed it
    w.advance(LEASE_MS + 1000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("treats a label that definitely never landed as unsent, and retries it once, on request", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-before";
    await submit(w, e, 1);
    w.advance(LEASE_MS + 1000);
    const held = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(held.state).toBe("sent-held");
    // A status read never starts anything on its own.
    w.advance(60_000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sent-held");
    expect(w.gh.calls.addLabel).toBe(1);
    const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
    expect(retried.state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(2);
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("stays unresolved, and applies nothing, while the history cannot be read", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-before";
    await submit(w, e, 1);
    w.advance(LEASE_MS + 1000);
    w.gh.eventsFail = true;
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sending");
    expect(w.gh.calls.addLabel).toBe(1);
  });
});

describe("the public build's capacity", () => {
  const start = (n: number) => ({ createdAt: new Date(Date.UTC(2026, 10, 20, n)).toISOString(), status: "completed" });

  it("holds an idea privately when the five weekly starts are used, then sends it when asked", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.runs = [1, 2, 3, 4, 5].map(start);
    const held = okView(await submit(w, e, 1));
    expect(held.state).toBe("held");
    expect(held.publicLines).toEqual({ want: WANT, how: HOW });
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
    // Waiting never sends. Only the child's own tap does, once there is room.
    w.gh.runs = [];
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("held");
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("building");
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("will not start a build that would replace a pending run", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.runs = [{ ...start(1), status: "queued" }];
    expect(okView(await submit(w, e, 1)).state).toBe("held");
    expect(w.gh.calls.createIssue ?? 0).toBe(0);
  });

  it("fails closed when the run list is incomplete or unreadable", async () => {
    for (const mode of ["incomplete", "down"] as const) {
      const w = makeWorld();
      const e = await enroll(w);
      if (mode === "incomplete") w.gh.runsComplete = false;
      else w.gh.runsFail = true;
      expect(okView(await submit(w, e, 1)).state).toBe("held");
      expect(w.gh.calls.createIssue ?? 0).toBe(0);
    }
  });

  it("re-checks before the label: a filed idea with no room is its own explicit held state", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    // Room for the issue, then none for the build.
    const realRuns = w.gh.listWorkflowRuns.bind(w.gh);
    let asked = 0;
    w.gh.listWorkflowRuns = async (since) => {
      asked += 1;
      return asked === 1 ? realRuns(since) : { complete: true, runs: [1, 2, 3, 4, 5].map(start) };
    };
    const v = okView(await submit(w, e, 1));
    expect(v.state).toBe("sent-held");
    expect(v.line).toMatch(/not started/);
    expect(v.issueUrl).not.toBeNull();
    expect(w.gh.calls.createIssue).toBe(1);
    expect(w.gh.calls.addLabel ?? 0).toBe(0);
    w.gh.listWorkflowRuns = realRuns;
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("building");
    expect(w.gh.calls.createIssue).toBe(1);
  });
});

describe("Ready: only a verified, exact result", () => {
  it("shows exactly one canonical preview, and two requests get two distinct playable links", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    const first = finishBuild(w, 101, 60, 60);
    w.advance(20_000);
    const r1 = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(r1.state).toBe("ready");
    expect(r1.previewUrl).toBe(first);
    expect(first).toBe(`https://barnes-ngb.github.io/block-muncher/previews/pr-60-${commitOf(60)}/`);

    await submit(w, e, 2);
    const second = finishBuild(w, 102, 70, 70);
    w.advance(20_000);
    const r2 = okView(await call(w, e, "status", { requestId: rid(2) }));
    expect(r2.state).toBe("ready");
    expect(r2.previewUrl).toBe(second);
    expect(second).not.toBe(first);
    // The first idea still answers with ITS link, not the newest one's.
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).previewUrl).toBe(first);
  });

  const cases: Array<[string, Partial<Parameters<typeof publishResult>[1]>]> = [
    ["a forged author", { author: { login: "github-actions[bot]", id: 123, type: "Bot" } }],
    ["a human pasting the shape", { author: { login: "someone", id: 5, type: "User" } }],
    ["a different issue's result", { issue: 102 }],
    ["a pull request whose head moved", { headSha: commitOf(999) }],
    ["a fork's pull request", { headRepo: "someone/block-muncher" }],
    ["the wrong branch", { headRef: "kid-request/issue-999" }],
    ["the wrong base", { baseRef: "release" }],
    ["a closed pull request", { prState: "closed" }],
    ["a missing pull request", { skipPull: true }],
    ["a digest that does not match the bytes", { digest: "0".repeat(64) }],
    ["an edited comment", { edited: true }],
  ];
  for (const [name, over] of cases) {
    it(`never shows ${name}`, async () => {
      const w = makeWorld();
      const e = await enroll(w);
      await submit(w, e, 1);
      publishResult(w.gh, { issue: 101, pr: 60, commit: commitOf(60), ...over });
      w.advance(20_000);
      const v = okView(await call(w, e, "status", { requestId: rid(1) }));
      expect(v.previewUrl).toBeNull();
      expect(v.state).not.toBe("ready");
      expect(["building", "sent-failed"]).toContain(v.state);
    });
  }

  it("refuses an ambiguous pair of results", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    finishBuild(w, 101, 60, 60);
    finishBuild(w, 101, 61, 61);
    w.advance(20_000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("sent-failed");
    expect(v.previewUrl).toBeNull();
  });

  it("refuses a redirect, an oversize binary, and a push that lands mid-check", async () => {
    for (const mode of ["redirect", "too-large", "moved"] as const) {
      const w = makeWorld();
      const e = await enroll(w);
      await submit(w, e, 1);
      finishBuild(w, 101, 60, 60);
      if (mode === "redirect") w.gh.rawOverride = { kind: "redirect" };
      if (mode === "too-large") w.gh.rawOverride = { kind: "too-large" };
      if (mode === "moved") {
        const real = w.gh.fetchRaw.bind(w.gh);
        w.gh.fetchRaw = async (url, max) => {
          const out = await real(url, max);
          const pull = w.gh.pulls.get(60);
          if (pull) w.gh.pulls.set(60, { ...pull, headSha: commitOf(1234) });
          return out;
        };
      }
      w.advance(20_000);
      const v = okView(await call(w, e, "status", { requestId: rid(1) }));
      expect(v.state).toBe("sent-failed");
      expect(v.previewUrl).toBeNull();
    }
  });

  it("keeps waiting when the proof cannot be read, and never guesses", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    finishBuild(w, 101, 60, 60);
    w.gh.eventsFail = true;
    w.advance(20_000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("building");
  });

  it("calls an unanswered build unfinished, or a closed issue so, and never promises a rebuild", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    w.advance(4 * 3_600_000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("sent-failed");
    expect(v.line).toMatch(/will not start by itself/);
    expect(v.canSend).toBe(false);
    expect(w.gh.calls.addLabel).toBe(1);

    const w2 = makeWorld();
    const e2 = await enroll(w2);
    await submit(w2, e2, 1);
    [...w2.gh.issues.values()][0].state = "closed";
    w2.advance(20_000);
    expect(okView(await call(w2, e2, "status", { requestId: rid(1) })).state).toBe("sent-failed");
  });

  it("throttles polling so a status loop cannot hammer GitHub", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    const before = w.gh.calls.comments ?? 0;
    for (let i = 0; i < 5; i += 1) await call(w, e, "status", { requestId: rid(1) });
    expect((w.gh.calls.comments ?? 0) - before).toBeLessThanOrEqual(1);
  });
});

describe("closed by default", () => {
  it("is disabled with no configuration or no GitHub client, touching nothing", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const noConfig = await handleAsk({ ...w.deps, config: null }, e.uid, {
      action: "load",
      grantId: e.grantId,
      deviceCredential: e.device,
    });
    expect(noConfig).toMatchObject({ ok: false, code: "disabled" });
    const noGh = await handleAsk({ ...w.deps, gh: null }, e.uid, {
      action: "load",
      grantId: e.grantId,
      deviceCredential: e.device,
    });
    expect(noGh).toMatchObject({ ok: false, code: "disabled" });
  });

  it("answers malformed input with a fixed message and no echo", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    for (const data of [null, "x", {}, { action: "mint-grant" }, { action: "load" }, { action: "status", grantId: e.grantId }]) {
      const res = await handleAsk(w.deps, e.uid, data);
      expect(res).toMatchObject({ ok: false, code: "bad-request" });
    }
    expect(hashCode("x")).toHaveLength(64);
  });

  it("fixes every failure to a canned sentence even when storage throws", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.db.runTransaction = async () => {
      throw new Error("PROVIDER SECRET PAYLOAD my phone 5551234567");
    };
    const res = await submit(w, e, 1);
    expect(res).toMatchObject({ ok: false, code: "unavailable" });
    expect(JSON.stringify(res)).not.toMatch(/SECRET|5551234567/);
  });
});
