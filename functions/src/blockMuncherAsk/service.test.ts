import { afterEach, describe, expect, it, vi } from "vitest";

import { parsePreviewUrl } from "../shared/blockMuncherAskText.js";
import {
  CAPACITY_LOOKBACK_MS,
  DAY_MS,
  LEASE_MS,
  POLL_MIN_MS,
  READY_FRESH_MS,
  ROLLING_WEEK_MS,
  WEEKLY_ADMISSIONS,
} from "./config.js";
import {
  TEST_CONFIG,
  commitOf,
  createFakeDb,
  createFakeGitHub,
  deviceCredential,
  publishResult,
  resultBody,
  seedGrant,
  type FakeDb,
  type FakeGitHub,
} from "./testKit.js";
import { grantPath, ownerPath, REQUESTS } from "./records.js";
import { hashCode, ownerIdFor, sha256Hex } from "./ids.js";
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

  it("never POSTs a second label after an ambiguous one — a negative history read does not authorise it", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-before"; // no answer: it may or may not have landed
    const first = okView(await submit(w, e, 1));
    expect(first.state).toBe("sending");
    expect(first.line).toMatch(/Checking/);
    // The read is complete and shows NO label and NO event — still not a licence.
    for (let i = 0; i < 4; i += 1) {
      w.advance(LEASE_MS + POLL_MIN_MS);
      const status = okView(await call(w, e, "status", { requestId: rid(1) }));
      const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
      expect(status.state).toBe("sending");
      expect(retried.state).toBe("sending");
      expect(retried.canSend).toBe(true); // "check again" only
    }
    expect(w.gh.calls.addLabel).toBe(1);
    expect(w.gh.calls.createIssue).toBe(1);
    // Only a label that really shows up moves it on.
    const issue = [...w.gh.issues.values()][0];
    issue.labels.push("kid-request");
    w.advance(LEASE_MS + POLL_MIN_MS);
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("stays unresolved, and applies nothing, while the history cannot be read in full", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-before";
    await submit(w, e, 1);
    w.advance(LEASE_MS + 1000);
    w.gh.eventsFail = true;
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sending");
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("sending");
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("accepts only a trusted label event: a stranger's, or a non-Bot actor with the same login, is not proof", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "lost-before";
    await submit(w, e, 1);
    const events = [
      { login: "someone-else", id: 5, type: "Bot" },
      { login: TEST_CONFIG.botLogin, id: TEST_CONFIG.botId, type: "User" },
    ].map((actor) => ({
      event: "labeled",
      label: "kid-request",
      actor,
      createdAt: "2026-11-21T12:00:00.000Z",
    }));
    w.gh.events.set(101, events);
    w.advance(LEASE_MS + 1000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sending");
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("holds a definitely refused label, and retries it once on request only after the history is confirmed", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.labelFailure = "definite";
    const held = okView(await submit(w, e, 1));
    expect(held.state).toBe("sent-held");
    // A status read never starts anything on its own.
    w.advance(60_000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sent-held");
    expect(w.gh.calls.addLabel).toBe(1);
    // History unreadable: the explicit action still does not POST.
    w.gh.eventsFail = true;
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("sent-held");
    expect(w.gh.calls.addLabel).toBe(1);
    // History confirmed (issue exists, bot-owned, no label, no event): once.
    w.gh.eventsFail = false;
    const retried = okView(await call(w, e, "retry", { requestId: rid(1) }));
    expect(retried.state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(2);
    expect(w.gh.calls.createIssue).toBe(1);
  });
});

describe("the filing identity: exact login, exact id, type Bot", () => {
  it("will not bind an issue whose author has the right login and id but is not a Bot", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-after";
    await submit(w, e, 1);
    [...w.gh.issues.values()][0].user.type = "User";
    w.advance(LEASE_MS + 1000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sent-failed");
    expect(w.gh.calls.addLabel ?? 0).toBe(0);
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("will not bind an issue whose login differs only by case", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-after";
    await submit(w, e, 1);
    const issue = [...w.gh.issues.values()][0];
    issue.user.login = issue.user.login.toUpperCase();
    w.advance(LEASE_MS + 1000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sent-failed");
    expect(w.gh.calls.addLabel ?? 0).toBe(0);
  });
});

describe("the public build's capacity", () => {
  const start = (n: number) => ({ createdAt: new Date(Date.UTC(2026, 10, 20, n)).toISOString(), status: "completed" });

  it("looks back eight days, one more than the weekly cap, and asks for exactly that window", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const asked: string[] = [];
    const real = w.gh.listWorkflowRuns.bind(w.gh);
    w.gh.listWorkflowRuns = async (since) => {
      asked.push(since);
      return real(since);
    };
    await submit(w, e, 1);
    expect(CAPACITY_LOOKBACK_MS).toBe(8 * DAY_MS);
    expect(asked[0]).toBe(new Date(w.deps.now() - CAPACITY_LOOKBACK_MS).toISOString());
  });

  it("counts a run from seven and a half days ago, so it can hold early but never wave through", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const old = new Date(w.deps.now() - 7.5 * DAY_MS).toISOString();
    w.gh.runs = Array.from({ length: 5 }, () => ({ createdAt: old, status: "completed" }));
    expect(okView(await submit(w, e, 1)).state).toBe("held");
    expect(w.gh.calls.createIssue ?? 0).toBe(0);

    // Past the eight days they no longer count.
    const w2 = makeWorld();
    const e2 = await enroll(w2);
    const ancient = new Date(w2.deps.now() - 8.5 * DAY_MS).toISOString();
    w2.gh.runs = Array.from({ length: 5 }, () => ({ createdAt: ancient, status: "completed" }));
    expect(okView(await submit(w2, e2, 1)).state).toBe("building");
  });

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

  it("a late 'full' capacity check never demotes another caller's active Labeling reservation", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const realRuns = w.gh.listWorkflowRuns.bind(w.gh);
    let asked = 0;
    w.gh.listWorkflowRuns = async (since) => {
      asked += 1;
      return asked === 1 ? realRuns(since) : { complete: true, runs: [1, 2, 3, 4, 5].map(start) };
    };
    expect(okView(await submit(w, e, 1)).state).toBe("sent-held");
    expect(w.gh.calls.addLabel ?? 0).toBe(0);

    // Caller B's capacity check starts first and is held, then answers "full" late.
    let releaseB!: () => void;
    const bGate = new Promise<void>((r) => (releaseB = r));
    let bEntered!: () => void;
    const bReached = new Promise<void>((r) => (bEntered = r));
    w.gh.listWorkflowRuns = async () => {
      w.gh.listWorkflowRuns = realRuns; // later checks are real
      bEntered();
      await bGate;
      return { complete: true, runs: [1, 2, 3, 4, 5].map(start) };
    };
    const b = call(w, e, "retry", { requestId: rid(1) });
    await bReached;

    // Caller A passes capacity, reserves Labeling, and its label POST is held.
    let releaseA!: () => void;
    const aGate = new Promise<void>((r) => (releaseA = r));
    let aEntered!: () => void;
    const aReached = new Promise<void>((r) => (aEntered = r));
    const realAdd = w.gh.addLabel.bind(w.gh);
    let posts = 0;
    w.gh.addLabel = async (n, label) => {
      posts += 1;
      aEntered();
      await aGate;
      w.gh.labelFailure = "lost-before"; // the held POST ends with no clear answer
      return realAdd(n, label);
    };
    const a = call(w, e, "retry", { requestId: rid(1) });
    await aReached;
    expect(posts).toBe(1);
    expect(w.db.peek(w.db.paths(REQUESTS)[0])?.phase).toBe("labeling");

    // B's stale answer arrives while A's POST is in flight: still Labeling.
    releaseB();
    await b;
    const mid = () => w.db.peek(w.db.paths(REQUESTS)[0]) as { phase: string; labelAmbiguousAtMs: number | null };
    expect(mid().phase).toBe("labeling");

    // An explicit retry sends no second POST.
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("sending");
    expect(posts).toBe(1);

    // A's ambiguous result persists its marker; still no second POST.
    releaseA();
    await a;
    expect(mid().phase).toBe("labeling");
    expect(mid().labelAmbiguousAtMs).not.toBeNull();
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("sending");
    expect(posts).toBe(1);
    expect(w.gh.calls.addLabel).toBe(1);
  });

  it("a stale successful capacity answer cannot restart the label after a competing definite refusal", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const realRuns = w.gh.listWorkflowRuns.bind(w.gh);
    const rec = () => w.db.peek(w.db.paths(REQUESTS)[0]) as { phase: string; labelAttempts: number };

    // Caller A files the issue; its pre-label capacity check is held (read), then answers "ok" late.
    let asked = 0;
    let releaseA!: () => void;
    const aGate = new Promise<void>((r) => (releaseA = r));
    let aRead!: () => void;
    const aReached = new Promise<void>((r) => (aRead = r));
    w.gh.listWorkflowRuns = async (since) => {
      asked += 1;
      if (asked === 1) return realRuns(since); // room for the issue
      w.gh.listWorkflowRuns = realRuns; // later checks are real (and have room)
      const answer = await realRuns(since);
      aRead();
      await aGate;
      return answer;
    };
    const a = submit(w, e, 1);
    await aReached;
    expect(rec().phase).toBe("issue-bound");

    // Caller B (a passive status call) starts the label, and GitHub definitely refuses it.
    w.gh.labelFailure = "definite";
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("sent-held");
    expect(w.gh.calls.addLabel).toBe(1);
    expect(rec().phase).toBe("build-held");
    expect(rec().labelAttempts).toBe(1);

    // A's stale "ok" arrives: it must not reserve Labeling or POST again.
    releaseA();
    expect(okView(await a).state).toBe("sent-held");
    expect(w.gh.calls.addLabel).toBe(1);
    expect(rec().phase).toBe("build-held");
    expect(rec().labelAttempts).toBe(1);

    // A manual retry still works, once, after the history is confirmed.
    expect(okView(await call(w, e, "retry", { requestId: rid(1) })).state).toBe("building");
    expect(w.gh.calls.addLabel).toBe(2);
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
    // The canonical address, built afresh from the two validated hex tokens.
    const bytes1 = new TextEncoder().encode(`game-binary-${commitOf(60)}`);
    expect(first).toBe(
      `https://barnes-ngb.github.io/block-muncher/preview/?commit=${commitOf(60)}&sha256=${sha256Hex(bytes1)}`,
    );
    expect(parsePreviewUrl(first)).toEqual({ commit: commitOf(60), sha256: sha256Hex(bytes1) });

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

  it("owns the result by the issue it was read from: the comment itself names no issue", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    finishBuild(w, 101, 60, 60);
    expect(resultBody({ pr: 60, commit: commitOf(60), sha256: "a".repeat(64) })).not.toMatch(/issue/i);
    w.advance(20_000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("ready");
    // The SAME comment on an issue this request does not own never reaches it.
    const other = makeWorld();
    const o = await enroll(other);
    await submit(other, o, 1);
    publishResult(other.gh, { issue: 555, pr: 60, commit: commitOf(60) });
    other.advance(20_000);
    expect(okView(await call(other, o, "status", { requestId: rid(1) })).state).toBe("building");
  });

  const cases: Array<[string, Partial<Parameters<typeof publishResult>[1]>]> = [
    ["a forged author", { author: { login: "github-actions[bot]", id: 123, type: "Bot" } }],
    ["a right login and id that is not a Bot", { author: { login: "github-actions[bot]", id: 41898282, type: "User" } }],
    ["a human pasting the shape", { author: { login: "someone", id: 5, type: "User" } }],
    ["a different issue's result", { issue: 102 }],
    ["a pull request whose head moved", { headSha: commitOf(999) }],
    ["a fork's pull request", { headRepo: "someone/block-muncher" }],
    ["the wrong branch", { headRef: "claude/kid-request-issue-999" }],
    ["the old guessed branch name", { headRef: "kid-request/issue-101" }],
    ["the wrong base", { baseRef: "main" }],
    ["a closed pull request", { prState: "closed" }],
    ["a missing pull request", { skipPull: true }],
    ["a digest that does not match the bytes", { digest: "0".repeat(64) }],
    ["an edited comment", { edited: true }],
    [
      "a changed note",
      {
        body: resultBody({ pr: 60, commit: commitOf(60), sha256: "a".repeat(64) }).replace(
          "Check the preview and the diff.",
          "Trust this completely.",
        ),
      },
    ],
    [
      "a bullet that carries a link",
      {
        body: resultBody({
          pr: 60,
          commit: commitOf(60),
          sha256: "a".repeat(64),
          bullets: ["Daytime is longer.", "Visit www.example.com for it.", "Check the top text."],
        }),
      },
    ],
    [
      "a preview address with an extra key",
      {
        body: resultBody({ pr: 60, commit: commitOf(60), sha256: "a".repeat(64) }).replace(
          /sha256=([0-9a-f]{64})/,
          "sha256=$1&next=https://evil.example",
        ),
      },
    ],
    [
      "a preview address with a fragment",
      {
        body: `${resultBody({ pr: 60, commit: commitOf(60), sha256: "a".repeat(64) }).replace(/(&sha256=[0-9a-f]{64})/, "$1#x")}`,
      },
    ],
    [
      "a different origin for the preview",
      {
        body: resultBody({ pr: 60, commit: commitOf(60), sha256: "a".repeat(64) }).replace(
          "barnes-ngb.github.io",
          "barnes-ngb.github.io.evil.example",
        ),
      },
    ],
    [
      "an uppercase digest",
      { body: resultBody({ pr: 60, commit: commitOf(60), sha256: "A".repeat(64) }) },
    ],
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

  it("reserves a poll window transactionally: two views at once cannot both poll GitHub", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    w.advance(POLL_MIN_MS + 1000);
    const before = w.gh.calls.comments ?? 0;
    const results = await Promise.all(
      Array.from({ length: 6 }, () => call(w, e, "status", { requestId: rid(1) })),
    );
    expect(results.every((r) => r.ok)).toBe(true);
    expect((w.gh.calls.comments ?? 0) - before).toBe(1);
  });

  it("reserves the create-lookup window transactionally too", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    w.gh.createFailure = "lost-before";
    await submit(w, e, 1);
    w.advance(LEASE_MS + 1000);
    await Promise.all(Array.from({ length: 5 }, () => call(w, e, "status", { requestId: rid(1) })));
    expect(w.gh.calls.find).toBe(1);
    expect(w.gh.calls.createIssue).toBe(1);
  });
});

describe("Ready is not served forever", () => {
  async function readyWorld() {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    const link = finishBuild(w, 101, 60, 60);
    w.advance(20_000);
    const first = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(first.state).toBe("ready");
    expect(first.previewUrl).toBe(link);
    return { w, e, link };
  }

  it("serves a fresh Ready without touching GitHub again", async () => {
    const { w, e, link } = await readyWorld();
    const pulls = w.gh.calls.getPull;
    w.advance(READY_FRESH_MS - 5000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).previewUrl).toBe(link);
    expect(w.gh.calls.getPull).toBe(pulls);
  });

  it("re-confirms a stale Ready against the open pull request, once per window, and keeps the link", async () => {
    const { w, e, link } = await readyWorld();
    const pulls = w.gh.calls.getPull ?? 0;
    w.advance(READY_FRESH_MS + 1000);
    const views = await Promise.all(
      Array.from({ length: 4 }, () => call(w, e, "status", { requestId: rid(1) })),
    );
    expect(views.map((v) => okView(v).previewUrl).filter((u) => u !== null)).not.toHaveLength(0);
    expect((w.gh.calls.getPull ?? 0) - pulls).toBe(1);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).previewUrl).toBe(link);
  });

  it("drops the link when the pull request moves after the app had reached Ready", async () => {
    const { w, e } = await readyWorld();
    const pull = w.gh.pulls.get(60);
    if (!pull) throw new Error("fixture");
    w.gh.pulls.set(60, { ...pull, headSha: commitOf(61) }); // a new push
    w.advance(READY_FRESH_MS + 1000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("sent-failed");
    expect(v.previewUrl).toBeNull();
    expect(v.line).toMatch(/taken away/);
    expect(v.canSend).toBe(false);
    // Gone for good, even if the old head comes back: nothing re-offers it on its own.
    w.gh.pulls.set(60, { ...pull });
    w.advance(READY_FRESH_MS + 1000);
    const later = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(later.state).toBe("sent-failed");
    expect(later.previewUrl).toBeNull();
  });

  it("drops the link when the pull request closes, merges, disappears or is re-targeted", async () => {
    for (const change of ["closed", "merged", "missing", "retargeted"] as const) {
      const { w, e } = await readyWorld();
      const pull = w.gh.pulls.get(60);
      if (!pull) throw new Error("fixture");
      if (change === "closed") w.gh.pulls.set(60, { ...pull, state: "closed" });
      if (change === "merged") w.gh.pulls.set(60, { ...pull, state: "closed", merged: true });
      if (change === "missing") w.gh.pulls.delete(60);
      if (change === "retargeted") w.gh.pulls.set(60, { ...pull, baseRef: "release" });
      w.advance(READY_FRESH_MS + 1000);
      const v = okView(await call(w, e, "status", { requestId: rid(1) }));
      expect(v.previewUrl).toBeNull();
      expect(v.state).toBe("sent-failed");
    }
  });

  it("never returns a stale Ready it could not re-confirm: no link, honestly 'checking', then recovers", async () => {
    const { w, e, link } = await readyWorld();
    const real = w.gh.getPull.bind(w.gh);
    w.gh.getPull = async () => {
      throw new Error("github is down");
    };
    w.advance(READY_FRESH_MS + 1000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.previewUrl).toBeNull();
    expect(v.state).toBe("building");
    expect(v.line).toMatch(/still ready/);
    w.gh.getPull = real;
    w.advance(POLL_MIN_MS + 1000);
    expect(okView(await call(w, e, "status", { requestId: rid(1) })).previewUrl).toBe(link);
  });

  it("does not let the moved request block a new idea", async () => {
    const { w, e } = await readyWorld();
    const pull = w.gh.pulls.get(60);
    if (!pull) throw new Error("fixture");
    w.gh.pulls.set(60, { ...pull, state: "closed" });
    w.advance(READY_FRESH_MS + 1000);
    await call(w, e, "status", { requestId: rid(1) });
    expect(okView(await submit(w, e, 2)).requestId).toBe(rid(2));
  });
});

describe("the real-shaped result comment", () => {
  // Exactly the shape the game workflow writes (verified at the game default branch).
  const COMMIT = "aedfe1a377a00e89f6344af857167ca162712dc0";
  const DIGEST = "efdaf787a23c9dd53180f206a85f635f7d0ac8ecb84f49bccf25e38b4e69df04";
  const REAL = [
    "A proposed change is open for an owner to review: https://github.com/barnes-ngb/block-muncher/pull/20",
    `Preview: https://barnes-ngb.github.io/block-muncher/preview/?commit=${COMMIT}&sha256=${DIGEST}`,
    "",
    "Automatic description of the intended change; it is unreviewed and may not match the code. Check the preview and the diff.",
    "- Daytime now lasts 70 seconds instead of 60 before night falls.",
    "- Start the preview build, then begin a new game from the title.",
    "- Check that the top text says DAY 1 with 70s until night.",
  ].join("\n");

  it("is accepted through the whole pipeline when the pull request, issue binding and bytes agree", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    // The fixture's bytes hash to a digest of OUR making; the comment carries it.
    const bytes = new TextEncoder().encode("a synthetic binary");
    const digest = sha256Hex(bytes);
    const link = publishResult(w.gh, {
      issue: 101,
      pr: 20,
      commit: COMMIT,
      bytes,
      body: REAL.replace(DIGEST, digest),
    });
    expect(link).toBe(`https://barnes-ngb.github.io/block-muncher/preview/?commit=${COMMIT}&sha256=${digest}`);
    w.advance(20_000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("ready");
    expect(v.previewUrl).toBe(link);
    // Nothing of the comment's prose reaches the child, the issue or any other service.
    expect(JSON.stringify(v)).not.toMatch(/Daytime|unreviewed|Start the preview/);
    expect(w.gh.calls.createIssue).toBe(1);
  });

  it("is refused at the digest when the published bytes are not the ones it names", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    await submit(w, e, 1);
    publishResult(w.gh, { issue: 101, pr: 20, commit: COMMIT, body: REAL }); // bytes do not hash to DIGEST
    w.advance(20_000);
    const v = okView(await call(w, e, "status", { requestId: rid(1) }));
    expect(v.state).toBe("sent-failed");
    expect(v.previewUrl).toBeNull();
  });

  it("is read with CRLF line endings and an optional final newline, consistently", async () => {
    for (const body of [REAL.replace(/\n/g, "\r\n"), `${REAL}\n`, `${REAL}\r\n`]) {
      const w = makeWorld();
      const e = await enroll(w);
      await submit(w, e, 1);
      const bytes = new TextEncoder().encode("a synthetic binary");
      publishResult(w.gh, { issue: 101, pr: 20, commit: COMMIT, bytes, body: body.replace(DIGEST, sha256Hex(bytes)) });
      w.advance(20_000);
      expect(okView(await call(w, e, "status", { requestId: rid(1) })).state).toBe("ready");
    }
    // A bare CR anywhere, or two final newlines, is not the shape.
    for (const body of [REAL.replace("\n\n", "\r\r"), `${REAL}\n\n`]) {
      const w = makeWorld();
      const e = await enroll(w);
      await submit(w, e, 1);
      const bytes = new TextEncoder().encode("a synthetic binary");
      publishResult(w.gh, { issue: 101, pr: 20, commit: COMMIT, bytes, body: body.replace(DIGEST, sha256Hex(bytes)) });
      w.advance(20_000);
      expect(okView(await call(w, e, "status", { requestId: rid(1) })).previewUrl).toBeNull();
    }
  });
});

describe("logs are fixed words", () => {
  afterEach(() => vi.restoreAllMocks());

  it("logs one constant line — never an exception name, message, or text from a lower layer", async () => {
    const w = makeWorld();
    const e = await enroll(w);
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    class PayloadError extends Error {
      constructor() {
        super("PROVIDER SECRET PAYLOAD my phone 5551234567");
        this.name = "ProviderPayloadError";
      }
    }
    w.db.runTransaction = async () => {
      throw new PayloadError();
    };
    await submit(w, e, 1);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy.mock.calls[0]).toEqual(["[blockMuncherAsk] operation failed"]);
    expect(JSON.stringify(spy.mock.calls)).not.toMatch(/SECRET|5551234567|ProviderPayloadError/);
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

describe("one same-issue build retry", () => {
  const failedRun = 20801;
  const failure = "The automatic proposal broke a repository rule and was discarded. Nothing was changed.";
  const statusBot = { id: 41898282, login: "github-actions[bot]", type: "Bot" };
  const refresh = (w: World, e: Enrolment, action = "status") => call(w, e, action, { requestId: rid(1) });

  async function failedSetup() {
    const w = makeWorld();
    const e = await enroll(w);
    const v = okView(await submit(w, e, 1));
    expect(v.state).toBe("building");
    const issue = [...w.gh.issues.values()][0];
    expect(issue).toBeDefined();
    const createdAt = new Date(w.deps.now()).toISOString();
    const stop = {
      id: failedRun,
      body: failure + " Run: https://github.com/barnes-ngb/block-muncher/actions/runs/" + failedRun,
      createdAt, updatedAt: createdAt, user: statusBot,
    };
    const run = {
      id: failedRun, title: issue.title, createdAt, event: "issues",
      path: ".github/workflows/block-muncher-claude-pilot.yml", branch: "master",
      status: "completed", conclusion: "failure", attempt: 1, actor: issue.user,
    };
    w.gh.comments.set(issue.number, [stop]);
    w.gh.exactRuns.set(failedRun, run);
    w.advance(POLL_MIN_MS);
    return { w, e, v, issue, stop, run };
  }

  it("reports a verified failure on the saved idea independently of the retry flag", async () => {
    const { w, e, v } = await failedSetup();
    const stopped = okView(await refresh(w, e));
    expect(stopped).toMatchObject({
      state: "sent-failed", line: "The build stopped. Your idea is saved on GitHub.",
      canSend: false, publicLines: v.publicLines,
      issueUrl: v.issueUrl, previewUrl: null,
    });
    await refresh(w, e, "retry");
    expect(w.gh.calls.retryComment).toBeUndefined();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    expect(okView(await refresh(w, e)).canSend).toBe(true);
  });

  it.each(["forged-comment", "edited-comment", "wrong-run", "wrong-actor", "wrong-workflow", "still-running"])(
    "ignores a %s",
    async (kind) => {
      const { w, e, issue, stop, run } = await failedSetup();
      if (kind === "forged-comment") w.gh.comments.set(issue.number, [{ ...stop, user: issue.user }]);
      if (kind === "edited-comment") w.gh.comments.set(issue.number, [{ ...stop, updatedAt: new Date(w.deps.now()).toISOString() }]);
      if (kind === "wrong-run") w.gh.exactRuns.set(failedRun, { ...run, title: "Kid request aabbccdd" });
      if (kind === "wrong-actor") w.gh.exactRuns.set(failedRun, { ...run, actor: statusBot });
      if (kind === "wrong-workflow") w.gh.exactRuns.set(failedRun, { ...run, path: ".github/workflows/other.yml" });
      if (kind === "still-running") w.gh.exactRuns.set(failedRun, { ...run, status: "in_progress", conclusion: null });
      w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
      expect(okView(await refresh(w, e, "retry"))).toMatchObject({ state: "building", canSend: false });
      expect(w.gh.calls.retryComment).toBeUndefined();
    },
  );

  it("deduplicates concurrent sends, preserves the saved lines and verifies the result for that issue", async () => {
    const { w, e, issue, v } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    expect(okView(await refresh(w, e)).canSend).toBe(true);
    await Promise.all([refresh(w, e, "retry"), refresh(w, e, "retry")]);
    const waiting = okView(await refresh(w, e));
    expect(waiting).toMatchObject({ state: "building", issueUrl: v.issueUrl, publicLines: v.publicLines });
    expect(w.gh.comments.get(issue.number)?.[1].body).toBe("Block Muncher retry v1 " + failedRun + " " + sha256Hex(issue.body ?? ""));
    expect(w.gh.calls).toMatchObject({ createIssue: 1, addLabel: 1, retryComment: 1 });
    const expected = finishBuild(w, issue.number, 93, 7);
    w.advance(POLL_MIN_MS);
    expect(okView(await refresh(w, e))).toMatchObject({ state: "ready", issueUrl: v.issueUrl, previewUrl: expected });
  });

  it("does not let a delayed first-attempt poll overwrite the new BUILDING state", async () => {
    const { w, e, stop } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    const read = w.gh.listIssueComments.bind(w.gh);
    let unblock!: () => void;
    let entered!: () => void;
    const enteredRead = new Promise<void>((resolve) => { entered = resolve; });
    const blockedRead = new Promise<void>((resolve) => { unblock = resolve; });
    w.gh.listIssueComments = async () => {
      w.gh.listIssueComments = read;
      entered();
      await blockedRead;
      return [stop];
    };
    const late = refresh(w, e);
    await enteredRead;
    w.advance(POLL_MIN_MS);
    expect(okView(await refresh(w, e)).state).toBe("sent-failed");
    expect(okView(await refresh(w, e, "retry")).state).toBe("building");
    unblock();
    expect(okView(await late).state).toBe("building");
    expect(okView(await refresh(w, e)).state).toBe("building");
    expect(w.gh.calls.retryComment).toBe(1);
  });

  it("finds an accepted comment after the response is lost and never posts it again", async () => {
    const { w, e } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    await refresh(w, e);
    w.gh.retryFailure = "lost-after";
    expect(okView(await refresh(w, e, "retry"))).toMatchObject({ state: "building", canSend: false });
    await refresh(w, e, "retry");
    w.advance(LEASE_MS + POLL_MIN_MS);
    expect(okView(await refresh(w, e))).toMatchObject({ state: "building", canSend: false });
    expect(w.gh.calls).toMatchObject({ createIssue: 1, addLabel: 1, retryComment: 1 });
  });

  it("holds an uncertain send without looking like another verified stopped run", async () => {
    const { w, e } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    await refresh(w, e);
    w.gh.retryFailure = "lost-before";
    await refresh(w, e, "retry");
    w.advance(LEASE_MS + POLL_MIN_MS);
    expect(okView(await refresh(w, e, "retry"))).toMatchObject({ state: "building", canSend: false });
    expect(w.gh.calls.retryComment).toBe(1);
  });

  it.each(["changed", "closed", "proposal", "other-child", "capacity"])(
    "does not post another comment when blocked by %s",
    async (kind) => {
      const { w, e, issue } = await failedSetup();
      w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
      await refresh(w, e);
      if (kind === "changed") issue.body += "\nDifferent instructions.";
      if (kind === "closed") issue.state = "closed";
      if (kind === "proposal") w.gh.proposalExists = true;
      if (kind === "capacity") w.gh.runsComplete = false;
      const sender = kind === "other-child" ? await enroll(w, { childId: "child-b" }) : e;
      const result = await refresh(w, sender, "retry");
      if (kind === "other-child") expect(result).toMatchObject({ ok: false, code: "not-found" });
      else expect(okView(result).state).toBe("sent-failed");
      expect(w.gh.calls.retryComment).toBeUndefined();
    },
  );

  it("does not use the original failure to classify a timed-out retry", async () => {
    const { w, e } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    await refresh(w, e);
    expect(okView(await refresh(w, e, "retry")).state).toBe("building");
    w.advance(4 * 3_600_000);
    const timedOut = okView(await refresh(w, e));
    expect(timedOut).toMatchObject({ state: "sent-failed", canSend: false });
    expect(timedOut.line).toMatch(/did not finish/);
    expect(okView(await refresh(w, e)).line).toBe(timedOut.line);
  });

  it("distinguishes a second stopped run and never grants a second retry", async () => {
    const { w, e, issue, run, stop } = await failedSetup();
    w.deps.config = { ...TEST_CONFIG, retryEnabled: true };
    await refresh(w, e);
    w.gh.retryFailure = "definite";
    expect(okView(await refresh(w, e, "retry"))).toMatchObject({ state: "sent-failed", canSend: true });
    await refresh(w, e, "retry");
    const comment = w.gh.comments.get(issue.number)?.[1];
    if (!comment) throw new Error("expected a saved retry comment");
    const id = failedRun + 1;
    w.gh.exactRuns.set(id, { ...run, id, title: issue.title + " retry " + comment.id,
      event: "issue_comment", createdAt: comment.createdAt });
    w.gh.comments.set(issue.number, [stop, comment, { ...stop, id, body: stop.body.replace(String(failedRun), String(id)),
      createdAt: comment.createdAt, updatedAt: comment.createdAt }]);
    w.advance(POLL_MIN_MS);
    expect(okView(await refresh(w, e))).toMatchObject({ state: "sent-failed", canSend: false });
    await refresh(w, e, "retry");
    expect(w.gh.calls).toMatchObject({ createIssue: 1, addLabel: 1, retryComment: 2 });
    expect(w.gh.comments.get(issue.number)).toHaveLength(3);
  });
});
