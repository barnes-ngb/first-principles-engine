// @vitest-environment node
import { createPublicKey, createVerify, generateKeyPairSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

import { buildPreviewUrl, isPreviewUrl, parsePreviewUrl } from "../shared/blockMuncherAskText.js";
import {
  BASE_BRANCH,
  PUBLIC_BUILD_START_CAP,
  RAW_MAX_BYTES,
  TRUSTED_RESULT_AUTHOR,
  WORKFLOW_FILE,
  branchForIssue,
  readBlockMuncherConfig,
} from "./config.js";
import { parseResultComment, previewUrlFor, rawUrlFor } from "./contract.js";
import {
  AppAuthError,
  TOKEN_REFRESH_MARGIN_MS,
  createInstallationTokenProvider,
  signAppJwt,
} from "./githubApp.js";
import {
  GhAmbiguousError,
  GhDefiniteError,
  createGitHubPort,
  type GitHubPort,
} from "./githubPort.js";
import { GRANTS, OWNERS, REQUESTS } from "./records.js";
import { DEFAULT_BULLETS, TEST_CONFIG, TEST_ENV, commitOf, resultBody } from "./testKit.js";

// ── Configuration ───────────────────────────────────────────────────────────

describe("server configuration: off unless every value is present and valid", () => {
  it("is disabled with nothing configured", () => {
    expect(readBlockMuncherConfig({})).toBeNull();
  });

  it("is disabled when ANY one value is missing", () => {
    for (const key of Object.keys(TEST_ENV)) {
      const partial: Record<string, string | undefined> = { ...TEST_ENV };
      delete partial[key];
      expect(readBlockMuncherConfig(partial)).toBeNull();
    }
    expect(readBlockMuncherConfig(TEST_ENV)).toEqual({
      botLogin: "bm-ask-app[bot]",
      botId: 777001,
      appId: "424242",
      installationId: "9090909",
    });
  });

  it("refuses unsafe identities, and any identity that is the game workflow's own", () => {
    const bad: Array<Record<string, string>> = [
      { BLOCK_MUNCHER_BOT_LOGIN: "github-actions" },
      { BLOCK_MUNCHER_BOT_LOGIN: "github-actions[bot]" },
      { BLOCK_MUNCHER_BOT_LOGIN: "GitHub-Actions[bot]" },
      { BLOCK_MUNCHER_BOT_LOGIN: "bad login" },
      { BLOCK_MUNCHER_BOT_LOGIN: "x[bot]y" },
      { BLOCK_MUNCHER_BOT_ID: "0" },
      { BLOCK_MUNCHER_BOT_ID: "abc" },
      { BLOCK_MUNCHER_BOT_ID: "12.5" },
      { BLOCK_MUNCHER_BOT_ID: String(TRUSTED_RESULT_AUTHOR.id) },
      { BLOCK_MUNCHER_APP_ID: "0" },
      { BLOCK_MUNCHER_APP_ID: "app-1" },
      { BLOCK_MUNCHER_INSTALLATION_ID: "-5" },
      { BLOCK_MUNCHER_INSTALLATION_ID: "1 2" },
    ];
    for (const over of bad) expect(readBlockMuncherConfig({ ...TEST_ENV, ...over })).toBeNull();
  });

  it("has no configurable paths, templates, workflow, base branch or repository", () => {
    const withExtras = readBlockMuncherConfig({
      ...TEST_ENV,
      BLOCK_MUNCHER_WORKFLOW_FILE: "evil.yml",
      BLOCK_MUNCHER_BASE_BRANCH: "evil",
      BLOCK_MUNCHER_BRANCH_TEMPLATE: "evil/{issue}",
      BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "evil/{sha}",
      BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/block-muncher/evil/{sha}/",
    });
    expect(withExtras).toEqual(readBlockMuncherConfig(TEST_ENV));
    expect(WORKFLOW_FILE).toBe("block-muncher-claude-pilot.yml");
    expect(BASE_BRANCH).toBe("master");
    expect(branchForIssue(19)).toBe("claude/kid-request-issue-19");
    expect(() => branchForIssue(0)).toThrow();
    expect(PUBLIC_BUILD_START_CAP).toBe(5);
  });
});

// ── The contract ────────────────────────────────────────────────────────────

describe("the contract: strict parse of the real-shaped comment, built URLs", () => {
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

  it("parses exactly the reviewed shape, returning only the pull request and the two hashes", () => {
    expect(parseResultComment(REAL)).toEqual({ pr: 20, commit: COMMIT, sha256: DIGEST });
    expect(resultBody({ pr: 20, commit: COMMIT, sha256: DIGEST })).toBe(REAL);
    expect(parseResultComment(`${REAL}\n`)).not.toBeNull();
    expect(parseResultComment(REAL.replace(/\n/g, "\r\n"))).not.toBeNull();
    expect(parseResultComment(`${REAL.replace(/\n/g, "\r\n")}\r\n`)).not.toBeNull();
    expect(Object.keys(parseResultComment(REAL) ?? {}).sort()).toEqual(["commit", "pr", "sha256"]);
  });

  it("rejects every deviation: other links, changed notes, extra or missing lines, odd tokens", () => {
    const bad: string[] = [
      "",
      `${REAL}\n\n`,
      `${REAL}\n- A fourth bullet.`,
      `intro\n${REAL}`,
      REAL.replace("\n\n", "\n"), // no blank line
      REAL.replace("\n\n", "\r\r"), // a bare CR
      REAL.replace("A proposed change", "a proposed change"),
      REAL.replace("Check the preview and the diff.", "Trust it."),
      REAL.replace("unreviewed", "reviewed"),
      REAL.replace("pull/20", "pull/020"),
      REAL.replace("pull/20", "pull/20/files"),
      REAL.replace("https://github.com/barnes-ngb/block-muncher", "https://github.com/someone/block-muncher"),
      REAL.replace("https://github.com", "http://github.com"),
      REAL.replace("barnes-ngb.github.io/block-muncher/preview/", "barnes-ngb.github.io/block-muncher/previews/"),
      REAL.replace("https://barnes-ngb.github.io", "https://barnes-ngb.github.io.evil.example"),
      REAL.replace("block-muncher/preview/?", "block-muncher/preview?"),
      REAL.replace(`commit=${COMMIT}&sha256=${DIGEST}`, `sha256=${DIGEST}&commit=${COMMIT}`), // key order
      REAL.replace(`&sha256=${DIGEST}`, `&sha256=${DIGEST}&x=1`), // an extra key
      REAL.replace(`&sha256=${DIGEST}`, `&sha256=${DIGEST}#frag`), // a fragment
      REAL.replace(COMMIT, COMMIT.slice(0, 12)), // short commit
      REAL.replace(DIGEST, DIGEST.toUpperCase()), // uppercase hex
      REAL.replace(DIGEST, DIGEST.slice(1)),
      REAL.replace("- Daytime", "* Daytime"),
      REAL.replace("- Daytime now lasts 70 seconds instead of 60 before night falls.", "- See https://example.com/play"),
      REAL.replace("- Daytime now lasts 70 seconds instead of 60 before night falls.", "- <b>bold</b> change."),
      REAL.replace("- Daytime now lasts 70 seconds instead of 60 before night falls.", "- [click](x)"),
      REAL.replace("- Daytime now lasts 70 seconds instead of 60 before night falls.", "-  two spaces."),
      REAL.replace("- Daytime now lasts 70 seconds instead of 60 before night falls.", "- "),
    ];
    for (const body of bad) expect(parseResultComment(body)).toBeNull();
    expect(DEFAULT_BULLETS).toHaveLength(3);
  });

  it("builds the preview and Raw URLs afresh from the two validated hex tokens only", () => {
    const parsed = { pr: 34, commit: commitOf(1), sha256: "a".repeat(64) };
    expect(previewUrlFor(parsed)).toBe(
      `https://barnes-ngb.github.io/block-muncher/preview/?commit=${commitOf(1)}&sha256=${"a".repeat(64)}`,
    );
    expect(rawUrlFor(parsed)).toBe(
      `https://raw.githubusercontent.com/barnes-ngb/block-muncher/${commitOf(1)}/assets/js/binary.js`,
    );
    expect(() => buildPreviewUrl("short", "a".repeat(64))).toThrow();
    expect(() => buildPreviewUrl(commitOf(1), "A".repeat(64))).toThrow();
    expect(() => rawUrlFor({ ...parsed, commit: "../../x" })).toThrow();
  });

  it("accepts exactly one preview address, in the browser and for authenticated status", () => {
    const good = buildPreviewUrl(commitOf(1), "b".repeat(64));
    expect(isPreviewUrl(good)).toBe(true);
    expect(parsePreviewUrl(good)).toEqual({ commit: commitOf(1), sha256: "b".repeat(64) });
    for (const bad of [
      "http://barnes-ngb.github.io/block-muncher/preview/?commit=" + commitOf(1) + "&sha256=" + "b".repeat(64),
      "https://evil.example/block-muncher/preview/?commit=" + commitOf(1) + "&sha256=" + "b".repeat(64),
      "https://barnes-ngb.github.io.evil.example/block-muncher/preview/?commit=" + commitOf(1) + "&sha256=" + "b".repeat(64),
      "https://barnes-ngb.github.io/other/preview/?commit=" + commitOf(1) + "&sha256=" + "b".repeat(64),
      "https://barnes-ngb.github.io/block-muncher/previews/pr-60-" + commitOf(1) + "/",
      "https://barnes-ngb.github.io/block-muncher/preview/",
      "https://barnes-ngb.github.io/block-muncher/preview/?commit=" + commitOf(1),
      "https://barnes-ngb.github.io/block-muncher/preview/?sha256=" + "b".repeat(64) + "&commit=" + commitOf(1),
      good + "&next=https://evil.example",
      good + "#fragment",
      good + "/",
      good.replace("preview/", "preview/../"),
      good.replace(commitOf(1), commitOf(1).toUpperCase()),
      `${good} `,
      null,
      42,
    ]) {
      expect(isPreviewUrl(bad)).toBe(false);
    }
  });
});

// ── The real transport, against a fake `fetch` ──────────────────────────────

interface FakeRes {
  status: number;
  json?: unknown;
  headers?: Record<string, string>;
  chunks?: Uint8Array[];
}

function respond(r: FakeRes) {
  return {
    status: r.status,
    headers: { get: (k: string) => r.headers?.[k.toLowerCase()] ?? null },
    json: async () => {
      if (r.json === undefined) throw new Error("no json");
      return r.json;
    },
    body: r.chunks
      ? {
          getReader: () => {
            let i = 0;
            return {
              read: async () => (i < (r.chunks as Uint8Array[]).length ? { done: false, value: (r.chunks as Uint8Array[])[i++] } : { done: true, value: undefined }),
              cancel: async () => undefined,
            };
          },
        }
      : null,
  } as unknown as Response;
}

const issueJson = (n: number, body = "x") => ({
  number: n,
  id: 9000 + n,
  state: "open",
  title: "t",
  body,
  user: { login: "bm-ask-app[bot]", id: 777001, type: "Bot" },
  labels: [{ name: "kid-request" }],
});

const TOKEN = "TEST-TOKEN-VALUE";

function portWith(
  handler: (url: string, init: Record<string, unknown>) => FakeRes | Error,
  getToken: () => Promise<string> = async () => TOKEN,
) {
  const seen: Array<{ url: string; init: Record<string, unknown> }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: Record<string, unknown>) => {
    seen.push({ url, init: init ?? {} });
    const out = handler(url, init ?? {});
    if (out instanceof Error) throw out;
    return respond(out);
  });
  const port: GitHubPort = createGitHubPort({
    getToken,
    botLogin: "bm-ask-app[bot]",
    fetchImpl,
  });
  return { port, seen, fetchImpl };
}

const headersOf = (init: Record<string, unknown>): Record<string, string> =>
  init.headers as Record<string, string>;

const REFUSAL = { message: "Validation Failed" };

describe("the GitHub transport: fixed hosts, no redirects, classified failures", () => {
  it("posts one issue to the fixed API host with the token only in the header", async () => {
    const { port, seen } = portWith(() => ({ status: 201, json: issueJson(7) }));
    const issue = await port.createIssue({ title: "t", body: "b" });
    expect(issue.number).toBe(7);
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.github.com/repos/barnes-ngb/block-muncher/issues");
    expect(seen[0].init.method).toBe("POST");
    expect(seen[0].init.redirect).toBe("manual");
    expect(headersOf(seen[0].init).Authorization).toBe(`Bearer ${TOKEN}`);
    expect(String(seen[0].init.body)).not.toContain(TOKEN);
  });

  describe("how a failed WRITE is classified", () => {
    it("calls only an explicit, listed 4xx with GitHub's JSON error a definite refusal", async () => {
      for (const status of [400, 401, 403, 404, 410, 422, 429]) {
        const { port } = portWith(() => ({ status, json: REFUSAL }));
        await expect(port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhDefiniteError);
        const labelled = portWith(() => ({ status, json: REFUSAL }));
        await expect(labelled.port.addLabel(101, "kid-request")).rejects.toBeInstanceOf(GhDefiniteError);
      }
    });

    it("treats every other outcome as permanently ambiguous until reconciled", async () => {
      const ambiguous: Array<[string, FakeRes | Error]> = [
        ["a 5xx", { status: 500, json: REFUSAL }],
        ["a 502", { status: 502, json: {} }],
        ["a 503", { status: 503, json: REFUSAL }],
        ["a 408", { status: 408, json: REFUSAL }],
        ["a redirect", { status: 302, json: {} }],
        ["a permanent redirect", { status: 301, json: {} }],
        ["a 4xx with no readable body", { status: 422 }],
        ["a 4xx whose body is not GitHub's error shape", { status: 403, json: { nope: true } }],
        ["a 4xx with a non-string message", { status: 403, json: { message: 5 } }],
        ["an unlisted 4xx", { status: 409, json: REFUSAL }],
        ["a 405", { status: 405, json: REFUSAL }],
        ["a 413", { status: 413, json: REFUSAL }],
        ["a 1xx-like odd status", { status: 199, json: REFUSAL }],
        ["a success with no readable body", { status: 201 }],
        ["a transport loss", new Error("socket hang up")],
        ["a timeout", Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" })],
      ];
      for (const [label, outcome] of ambiguous) {
        const { port } = portWith(() => outcome);
        await expect(port.createIssue({ title: "t", body: "b" }), label).rejects.toBeInstanceOf(GhAmbiguousError);
        const labelled = portWith(() => outcome);
        await expect(labelled.port.addLabel(101, "kid-request"), label).rejects.toBeInstanceOf(GhAmbiguousError);
      }
    });

    it("never sends a write a second time inside the port — not even after a 401", async () => {
      const { port, fetchImpl } = portWith(() => ({ status: 401, json: { message: "Bad credentials" } }));
      await expect(port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhDefiniteError);
      expect(fetchImpl).toHaveBeenCalledTimes(1);
      const lost = portWith(() => new Error("lost"));
      await expect(lost.port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhAmbiguousError);
      expect(lost.fetchImpl).toHaveBeenCalledTimes(1);
    });

    it("sends nothing, and calls the write NOT SENT, when the installation token cannot be obtained", async () => {
      const getToken = vi.fn(async () => {
        throw new AppAuthError();
      });
      const { port, fetchImpl } = portWith(() => ({ status: 201, json: issueJson(1) }), getToken);
      await expect(port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhDefiniteError);
      await expect(port.addLabel(1, "kid-request")).rejects.toBeInstanceOf(GhDefiniteError);
      expect(fetchImpl).not.toHaveBeenCalled();
      // A read with no credential is merely unavailable.
      await expect(port.getIssue(1)).rejects.toBeInstanceOf(GhAmbiguousError);
    });

    it("fetches the token before a write and only once per request", async () => {
      const getToken = vi.fn(async () => TOKEN);
      const { port } = portWith(() => ({ status: 201, json: issueJson(7) }), getToken);
      await port.createIssue({ title: "t", body: "b" });
      expect(getToken).toHaveBeenCalledTimes(1);
    });
  });

  it("adds exactly one label per call", async () => {
    const { port, seen } = portWith(() => ({ status: 200, json: [{ name: "kid-request" }] }));
    await port.addLabel(101, "kid-request");
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.github.com/repos/barnes-ngb/block-muncher/issues/101/labels");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ labels: ["kid-request"] });
    const refused = portWith(() => ({ status: 403, json: REFUSAL }));
    await expect(refused.port.addLabel(101, "kid-request")).rejects.toBeInstanceOf(GhDefiniteError);
  });

  it("reads a missing issue as null and an unreadable one as a failure", async () => {
    expect(await portWith(() => ({ status: 404, json: {} })).port.getIssue(1)).toBeNull();
    await expect(portWith(() => ({ status: 500 })).port.getIssue(1)).rejects.toBeInstanceOf(GhAmbiguousError);
    const got = await portWith(() => ({ status: 200, json: issueJson(5) })).port.getIssue(5);
    expect(got?.labels).toEqual(["kid-request"]);
    expect(got?.user).toEqual({ login: "bm-ask-app[bot]", id: 777001, type: "Bot" });
  });

  it("looks up its own issue by marker among the bot's issues, skipping pull requests", async () => {
    const marker = "bmask-000000000000000000000001";
    const rows = [
      { ...issueJson(1, "other") },
      { ...issueJson(2, `a\nRequest: ${marker}`), pull_request: {} },
      issueJson(3, `a\nRequest: ${marker}`),
    ];
    const { port, seen } = portWith(() => ({ status: 200, json: rows }));
    const hit = await port.findBotIssueByMarker(marker, "2026-11-21T00:00:00.000Z");
    expect(hit.kind === "found" && hit.issue.number).toBe(3);
    expect(seen[0].url).toContain("creator=bm-ask-app%5Bbot%5D");
    const none = await portWith(() => ({ status: 200, json: [rows[0]] })).port.findBotIssueByMarker(marker, "x");
    expect(none.kind).toBe("absent");
    const dup = await portWith(() => ({ status: 200, json: [rows[2], rows[2]] })).port.findBotIssueByMarker(marker, "x");
    expect(dup.kind).toBe("unavailable");
    const broken = await portWith(() => ({ status: 500 })).port.findBotIssueByMarker(marker, "x");
    expect(broken.kind).toBe("unavailable");
  });

  it("carries the actor's type on label events, so a non-Bot actor is distinguishable", async () => {
    const { port } = portWith(() => ({
      status: 200,
      json: [
        {
          event: "labeled",
          label: { name: "kid-request" },
          actor: { login: "bm-ask-app[bot]", id: 777001, type: "Bot" },
          created_at: "2026-11-21T12:00:00Z",
        },
      ],
    }));
    const events = await port.listIssueEvents(101);
    expect(events?.[0].actor).toEqual({ login: "bm-ask-app[bot]", id: 777001, type: "Bot" });
  });

  it("will not trust a run count it could not read in full", async () => {
    const run = (i: number) => ({ created_at: `2026-11-2${i}T00:00:00Z`, status: "completed" });
    const { port, seen } = portWith((url) => ({
      status: 200,
      json: { total_count: 1, workflow_runs: [run(url.includes("event=issue_comment") ? 2 : 1)] },
    }));
    const full = await port.listWorkflowRuns("x");
    expect(new URL(seen[0].url).searchParams.get("event")).toBe("issues");
    expect(new URL(seen[1].url).searchParams.get("event")).toBe("issue_comment");
    expect(new URL(seen[1].url).searchParams.get("actor")).toBe(TEST_CONFIG.botLogin);
    expect(full.complete).toBe(true);
    expect(full.runs).toHaveLength(2);
    const more = await portWith(() => ({ status: 200, json: { total_count: 9, workflow_runs: [run(1)] } })).port.listWorkflowRuns("x");
    expect(more.complete).toBe(false);
    await expect(
      portWith(() => ({ status: 200, json: { nope: true } })).port.listWorkflowRuns("x"),
    ).rejects.toBeInstanceOf(GhAmbiguousError);
  });

  describe("the Issues token never travels to a public endpoint", () => {
    const pull = {
      number: 20,
      state: "open",
      merged: false,
      head: { sha: commitOf(1), ref: "claude/kid-request-issue-19", repo: { full_name: "barnes-ngb/block-muncher" } },
      base: { ref: "master", repo: { full_name: "barnes-ngb/block-muncher" } },
    };

    it("sends it to Issues endpoints, and sends NO Authorization to Pulls, Actions or Raw", async () => {
      const { port, seen } = portWith((url) => {
        if (url.includes("/pulls/")) return { status: 200, json: pull };
        if (url.includes("/actions/")) return { status: 200, json: { total_count: 0, workflow_runs: [] } };
        if (url.includes("/comments") || url.includes("/events")) return { status: 200, json: [] };
        if (url.includes("/issues?")) return { status: 200, json: [] };
        if (url.includes("/issues/")) return { status: 200, json: issueJson(5) };
        return { status: 200, chunks: [new Uint8Array([1])] };
      });
      const rawUrl = `https://raw.githubusercontent.com/barnes-ngb/block-muncher/${commitOf(1)}/assets/js/binary.js`;
      await port.getPull(20);
      await port.listWorkflowRuns("2026-11-13T00:00:00.000Z");
      await port.fetchRaw(rawUrl, RAW_MAX_BYTES);
      const publicCalls = seen.splice(0);
      expect(publicCalls).toHaveLength(4);
      for (const call of publicCalls) {
        expect(Object.keys(headersOf(call.init)).map((k) => k.toLowerCase())).not.toContain("authorization");
        expect(JSON.stringify(call)).not.toContain(TOKEN);
        expect(call.init.redirect).toBe("manual");
      }
      expect(publicCalls[0].url).toBe("https://api.github.com/repos/barnes-ngb/block-muncher/pulls/20");
      expect(publicCalls[1].url).toContain(
        "https://api.github.com/repos/barnes-ngb/block-muncher/actions/workflows/block-muncher-claude-pilot.yml/runs?",
      );
      expect(publicCalls[3].url).toBe(rawUrl);

      await port.getIssue(5);
      await port.listIssueComments(5);
      await port.listIssueEvents(5);
      await port.findBotIssueByMarker("bmask-000000000000000000000001", "x");
      expect(seen).toHaveLength(4);
      for (const call of seen) expect(headersOf(call.init).Authorization).toBe(`Bearer ${TOKEN}`);
    });

    it("does not even ask for a token when only public endpoints are read", async () => {
      const getToken = vi.fn(async () => TOKEN);
      const { port } = portWith(() => ({ status: 200, json: pull }), getToken);
      await port.getPull(20);
      expect(getToken).not.toHaveBeenCalled();
    });

    it("reads a pull request as anonymous and maps its refs", async () => {
      const got = await portWith(() => ({ status: 200, json: pull })).port.getPull(20);
      expect(got).toMatchObject({
        number: 20,
        state: "open",
        merged: false,
        headRef: "claude/kid-request-issue-19",
        headRepo: "barnes-ngb/block-muncher",
        baseRef: "master",
        baseRepo: "barnes-ngb/block-muncher",
      });
      expect(await portWith(() => ({ status: 404, json: {} })).port.getPull(1)).toBeNull();
    });
  });

  describe("Raw bytes", () => {
    const url = `https://raw.githubusercontent.com/barnes-ngb/block-muncher/${commitOf(1)}/assets/js/binary.js`;

    it("returns the exact bytes", async () => {
      const { port } = portWith(() => ({ status: 200, chunks: [new Uint8Array([1, 2]), new Uint8Array([3])] }));
      expect(await port.fetchRaw(url, RAW_MAX_BYTES)).toEqual({ kind: "ok", bytes: new Uint8Array([1, 2, 3]) });
    });

    it("never fetches a foreign host, another repository, another path, or a URL with a query", async () => {
      const { port, fetchImpl } = portWith(() => ({ status: 200, chunks: [new Uint8Array([1])] }));
      for (const bad of [
        "https://evil.example/x",
        "https://raw.githubusercontent.com/someone/else/main/x.bin",
        `${url}?token=1`,
        `${url}#frag`,
        url.replace("assets/js/binary.js", "assets/js/other.js"),
        url.replace(commitOf(1), "main"),
        url.replace(commitOf(1), commitOf(1).slice(0, 12)),
        url.replace("https://", "http://"),
        `${url}/`,
      ]) {
        expect(await port.fetchRaw(bad, RAW_MAX_BYTES)).toEqual({ kind: "error" });
      }
      expect(fetchImpl).not.toHaveBeenCalled();
    });

    it("fails closed on a redirect, a 404, an odd status, and caps the size", async () => {
      expect(await portWith(() => ({ status: 302 })).port.fetchRaw(url, 10)).toEqual({ kind: "redirect" });
      expect(await portWith(() => ({ status: 404 })).port.fetchRaw(url, 10)).toEqual({ kind: "not-found" });
      expect(await portWith(() => ({ status: 500 })).port.fetchRaw(url, 10)).toEqual({ kind: "error" });
      expect(
        await portWith(() => ({ status: 200, headers: { "content-length": "999" }, chunks: [new Uint8Array(1)] })).port.fetchRaw(url, 10),
      ).toEqual({ kind: "too-large" });
      expect(
        await portWith(() => ({ status: 200, chunks: [new Uint8Array(6), new Uint8Array(6)] })).port.fetchRaw(url, 10),
      ).toEqual({ kind: "too-large" });
      expect(await portWith(() => new Error("down")).port.fetchRaw(url, 10)).toEqual({ kind: "error" });
    });
  });
});

// ── The GitHub App installation exchange: synthetic key, synthetic transport ──

describe("the GitHub App installation exchange", () => {
  // A throwaway key generated in memory for this test only — never a real key.
  const { privateKey, publicKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
  const T0 = Date.UTC(2026, 10, 21, 12, 0, 0);
  const grantBody = (expiresAtMs: number, over: Record<string, unknown> = {}) => ({
    token: "ghs_synthetic_installation_token_value",
    expires_at: new Date(expiresAtMs).toISOString(),
    permissions: { issues: "write", metadata: "read" },
    repository_selection: "selected",
    repositories: [{ name: "block-muncher", full_name: "barnes-ngb/block-muncher" }],
    ...over,
  });

  function exchangeWith(
    handler: (n: number) => FakeRes | Error,
    clock: { t: number } = { t: T0 },
    key: string = privateKey,
  ) {
    const seen: Array<{ url: string; init: Record<string, unknown> }> = [];
    let n = 0;
    const fetchImpl = vi.fn(async (url: string, init?: Record<string, unknown>) => {
      seen.push({ url, init: init ?? {} });
      n += 1;
      const out = handler(n);
      if (out instanceof Error) throw out;
      return respond(out);
    });
    const getToken = createInstallationTokenProvider({
      appId: "424242",
      installationId: "9090909",
      privateKey: key,
      fetchImpl,
      now: () => clock.t,
    });
    return { getToken, seen, fetchImpl, clock };
  }

  it("signs a short RS256 App JWT that verifies against the public key", () => {
    const jwt = signAppJwt("424242", privateKey, T0);
    const [h, p, s] = jwt.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    const payload = JSON.parse(Buffer.from(p, "base64url").toString()) as { iat: number; exp: number; iss: string };
    expect(payload.iss).toBe("424242");
    expect(payload.exp - payload.iat).toBeLessThanOrEqual(10 * 60);
    expect(payload.exp - payload.iat).toBeGreaterThan(0);
    expect(payload.iat).toBeLessThan(Math.floor(T0 / 1000)); // backdated for clock drift
    expect(payload.exp).toBeGreaterThan(Math.floor(T0 / 1000));
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${h}.${p}`);
    expect(verifier.verify(createPublicKey(publicKey), Buffer.from(s, "base64url"))).toBe(true);
  });

  it("asks the one fixed endpoint for a token scoped to block-muncher with Issues write only", async () => {
    const { getToken, seen } = exchangeWith(() => ({ status: 201, json: grantBody(T0 + 3_600_000) }));
    expect(await getToken()).toBe("ghs_synthetic_installation_token_value");
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.github.com/app/installations/9090909/access_tokens");
    expect(seen[0].init.method).toBe("POST");
    expect(seen[0].init.redirect).toBe("manual");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({
      repositories: ["block-muncher"],
      permissions: { issues: "write" },
    });
    const auth = headersOf(seen[0].init).Authorization;
    expect(auth).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
    // The credential it presented is the App JWT, which carries no secret.
    expect(String(seen[0].init.body)).not.toContain("PRIVATE KEY");
    expect(JSON.stringify(seen)).not.toContain("PRIVATE KEY");
  });

  it("reuses the token until shortly before the expiry GitHub returned, then exchanges again", async () => {
    const expiry = T0 + 3_600_000;
    const clock = { t: T0 };
    // Each exchange returns a token good for an hour from the moment it is asked.
    const { getToken, fetchImpl } = exchangeWith(() => ({ status: 201, json: grantBody(clock.t + 3_600_000) }), clock);
    await getToken();
    clock.t = expiry - TOKEN_REFRESH_MARGIN_MS - 1000; // still comfortably valid
    await getToken();
    await getToken();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    clock.t = expiry - TOKEN_REFRESH_MARGIN_MS + 1000; // inside the margin
    await getToken();
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("shares one exchange between concurrent callers", async () => {
    const { getToken, fetchImpl } = exchangeWith(() => ({ status: 201, json: grantBody(T0 + 3_600_000) }));
    const tokens = await Promise.all([getToken(), getToken(), getToken()]);
    expect(new Set(tokens).size).toBe(1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("fails with ONE fixed generic error — never text from a lower layer — and caches nothing", async () => {
    const failures: Array<[string, FakeRes | Error]> = [
      ["a refusal", { status: 401, json: { message: "A JSON web token could not be decoded SECRET-DETAIL" } }],
      ["a server error", { status: 500, json: { message: "boom SECRET-DETAIL" } }],
      ["a redirect", { status: 302, json: {} }],
      ["a 200 instead of 201", { status: 200, json: grantBody(T0 + 3_600_000) }],
      ["transport loss", new Error("ECONNRESET SECRET-DETAIL")],
      ["an unreadable body", { status: 201 }],
      ["no token", { status: 201, json: { ...grantBody(T0 + 3_600_000), token: undefined } }],
      ["a non-string token", { status: 201, json: grantBody(T0 + 3_600_000, { token: 12345678 }) }],
      ["an expiry already inside the margin", { status: 201, json: grantBody(T0 + 30_000) }],
      ["an unreadable expiry", { status: 201, json: grantBody(T0, { expires_at: "someday" }) }],
      ["broader permissions", { status: 201, json: grantBody(T0 + 3_600_000, { permissions: { issues: "write", pull_requests: "write" } }) }],
      ["read-only issues", { status: 201, json: grantBody(T0 + 3_600_000, { permissions: { issues: "read" } }) }],
      ["no issues permission", { status: 201, json: grantBody(T0 + 3_600_000, { permissions: { metadata: "read" } }) }],
      ["all repositories", { status: 201, json: grantBody(T0 + 3_600_000, { repository_selection: "all" }) }],
      ["a different repository", { status: 201, json: grantBody(T0 + 3_600_000, { repositories: [{ name: "other-repo" }] }) }],
      [
        "two repositories",
        { status: 201, json: grantBody(T0 + 3_600_000, { repositories: [{ name: "block-muncher" }, { name: "other" }] }) },
      ],
      ["no repositories", { status: 201, json: grantBody(T0 + 3_600_000, { repositories: undefined }) }],
    ];
    for (const [label, outcome] of failures) {
      const { getToken, fetchImpl } = exchangeWith(() => outcome);
      const error = await getToken().then(
        () => null,
        (e: unknown) => e,
      );
      expect(error, label).toBeInstanceOf(AppAuthError);
      expect((error as Error).message, label).toBe("github app authentication failed");
      expect(JSON.stringify(error), label).not.toContain("SECRET-DETAIL");
      // Nothing was cached: the next call tries again.
      await getToken().catch(() => undefined);
      expect(fetchImpl, label).toHaveBeenCalledTimes(2);
    }
  });

  it("fails fixed, and sends nothing, when the private key is unusable", async () => {
    const { getToken, fetchImpl } = exchangeWith(() => ({ status: 201, json: grantBody(T0 + 3_600_000) }), { t: T0 }, "not a key");
    await expect(getToken()).rejects.toBeInstanceOf(AppAuthError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("accepts a PEM whose newlines were stored as the two characters backslash-n", async () => {
    const escaped = privateKey.replace(/\n/g, "\\n");
    const { getToken } = exchangeWith(() => ({ status: 201, json: grantBody(T0 + 3_600_000) }), { t: T0 }, escaped);
    await expect(getToken()).resolves.toBe("ghs_synthetic_installation_token_value");
  });

  it("feeds the port: the issue POST carries the installation token, and a failed exchange sends no POST", async () => {
    const { getToken } = exchangeWith(() => ({ status: 201, json: grantBody(T0 + 3_600_000) }));
    const { port, seen } = portWith(() => ({ status: 201, json: issueJson(7) }), getToken);
    await port.createIssue({ title: "t", body: "b" });
    expect(headersOf(seen[0].init).Authorization).toBe("Bearer ghs_synthetic_installation_token_value");

    const broken = exchangeWith(() => ({ status: 500, json: {} }));
    const second = portWith(() => ({ status: 201, json: issueJson(8) }), broken.getToken);
    await expect(second.port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhDefiniteError);
    expect(second.fetchImpl).not.toHaveBeenCalled();
  });
});

// ── Storage ─────────────────────────────────────────────────────────────────

describe("storage: no rule, index or migration — the global deny IS the access control", () => {
  const rules = readFileSync(fileURLToPath(new URL("../../../firestore.rules", import.meta.url)), "utf8");

  it("ends in a global deny and never names the new top-level collections", () => {
    expect(rules).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
    for (const name of [GRANTS, OWNERS, REQUESTS]) expect(rules).not.toContain(name);
  });

  it("keeps the collections top-level, never under a family a browser can write", () => {
    for (const name of [GRANTS, OWNERS, REQUESTS]) expect(name).not.toContain("/");
  });

  it("uses the shared test config for the one filing identity", () => {
    expect(TEST_CONFIG.botLogin).toBe("bm-ask-app[bot]");
  });
});
