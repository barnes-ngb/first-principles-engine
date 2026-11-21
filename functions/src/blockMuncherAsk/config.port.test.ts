import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";

import { RAW_MAX_BYTES, expandTemplate, readBlockMuncherConfig } from "./config.js";
import { isPreviewUrl, parseResultComment, previewUrlFor, rawUrlFor } from "./contract.js";
import {
  GhAmbiguousError,
  GhDefiniteError,
  createGitHubPort,
  type GitHubPort,
} from "./githubPort.js";
import { GRANTS, OWNERS, REQUESTS } from "./records.js";
import { TEST_CONFIG, commitOf, resultBody } from "./testKit.js";

const ENV = {
  BLOCK_MUNCHER_BOT_LOGIN: "bm-ask-bot",
  BLOCK_MUNCHER_BOT_ID: "777001",
  BLOCK_MUNCHER_WORKFLOW_FILE: "kid-request.yml",
  BLOCK_MUNCHER_BASE_BRANCH: "main",
  BLOCK_MUNCHER_BRANCH_TEMPLATE: "kid-request/issue-{issue}",
  BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "previews/{sha}/game.bin",
  BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/block-muncher/previews/pr-{pr}-{sha}/",
};

describe("server configuration: off unless every value is present and valid", () => {
  it("is disabled with nothing configured", () => {
    expect(readBlockMuncherConfig({})).toBeNull();
  });

  it("is disabled when ANY one value is missing", () => {
    for (const key of Object.keys(ENV)) {
      const partial: Record<string, string | undefined> = { ...ENV };
      delete partial[key];
      expect(readBlockMuncherConfig(partial)).toBeNull();
    }
    expect(readBlockMuncherConfig(ENV)).toMatchObject({ botLogin: "bm-ask-bot", botId: 777001 });
  });

  it("refuses unsafe identities and templates", () => {
    const bad: Array<Record<string, string>> = [
      { BLOCK_MUNCHER_BOT_LOGIN: "github-actions" },
      { BLOCK_MUNCHER_BOT_LOGIN: "bad login" },
      { BLOCK_MUNCHER_BOT_ID: "0" },
      { BLOCK_MUNCHER_BOT_ID: "abc" },
      { BLOCK_MUNCHER_WORKFLOW_FILE: "../x.yml" },
      { BLOCK_MUNCHER_BRANCH_TEMPLATE: "kid-request/fixed" },
      { BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "/abs/{sha}.bin" },
      { BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "a/../{sha}.bin" },
      { BLOCK_MUNCHER_RAW_PATH_TEMPLATE: "a/{secret}/{sha}.bin" },
      { BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/other-site/{sha}/" },
      { BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/block-muncher/fixed/" },
      { BLOCK_MUNCHER_PAGES_PATH_TEMPLATE: "/block-muncher/{sha}/?x=1" },
    ];
    for (const over of bad) expect(readBlockMuncherConfig({ ...ENV, ...over })).toBeNull();
  });

  it("expands templates only with well-formed values", () => {
    expect(expandTemplate("a/{issue}/{pr}", { issue: 3, pr: 4 })).toBe("a/3/4");
    expect(() => expandTemplate("a/{sha}", { sha: "xyz" })).toThrow();
    expect(() => expandTemplate("a/{issue}", { issue: -1 })).toThrow();
  });
});

describe("the contract: strict parse, built URLs", () => {
  const body = resultBody({ issue: 12, pr: 34, commit: commitOf(1), sha256: "a".repeat(64) });

  it("parses exactly the reviewed shape", () => {
    expect(parseResultComment(body)).toEqual({ issue: 12, pr: 34, commit: commitOf(1), sha256: "a".repeat(64) });
    expect(parseResultComment(`${body}\n`)).not.toBeNull();
    expect(parseResultComment(body.replace(/\n/g, "\r\n"))).not.toBeNull();
  });

  it("rejects extras, other links, uppercase digests and short commits", () => {
    for (const bad of [
      `${body}\nhttps://example.com/play`,
      `intro\n${body}`,
      body.replace(commitOf(1), commitOf(1).slice(0, 12)),
      body.replace("a".repeat(64), "A".repeat(64)),
      body.replace("#34", "#034"),
      body.replace("Preview ready", "Preview READY"),
      "",
    ]) {
      expect(parseResultComment(bad)).toBeNull();
    }
  });

  it("builds the preview and Raw URLs from verified numbers only", () => {
    const parsed = { issue: 12, pr: 34, commit: commitOf(1), sha256: "a".repeat(64) };
    expect(previewUrlFor(TEST_CONFIG, parsed)).toBe(
      `https://barnes-ngb.github.io/block-muncher/previews/pr-34-${commitOf(1)}/`,
    );
    expect(rawUrlFor(TEST_CONFIG, parsed)).toBe(
      `https://raw.githubusercontent.com/barnes-ngb/block-muncher/${commitOf(1)}/previews/${commitOf(1)}/game.bin`,
    );
    expect(isPreviewUrl(previewUrlFor(TEST_CONFIG, parsed))).toBe(true);
    for (const bad of [
      "http://barnes-ngb.github.io/block-muncher/x/",
      "https://evil.example/block-muncher/x/",
      "https://barnes-ngb.github.io/other/x/",
      "https://barnes-ngb.github.io/block-muncher/x/?next=https://evil",
      "https://barnes-ngb.github.io/block-muncher/../x/",
      "https://barnes-ngb.github.io.evil.example/block-muncher/x/",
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
  user: { login: "bm-ask-bot", id: 777001, type: "User" },
  labels: [{ name: "kid-request" }],
});

function portWith(handler: (url: string, init: Record<string, unknown>) => FakeRes | Error) {
  const seen: Array<{ url: string; init: Record<string, unknown> }> = [];
  const fetchImpl = vi.fn(async (url: string, init?: Record<string, unknown>) => {
    seen.push({ url, init: init ?? {} });
    const out = handler(url, init ?? {});
    if (out instanceof Error) throw out;
    return respond(out);
  });
  const port: GitHubPort = createGitHubPort({
    token: "TEST-TOKEN-VALUE",
    botLogin: "bm-ask-bot",
    workflowFile: "kid-request.yml",
    fetchImpl,
  });
  return { port, seen, fetchImpl };
}

describe("the GitHub transport: fixed hosts, no redirects, classified failures", () => {
  it("posts one issue to the fixed API host with the token only in the header", async () => {
    const { port, seen } = portWith(() => ({ status: 201, json: issueJson(7) }));
    const issue = await port.createIssue({ title: "t", body: "b" });
    expect(issue.number).toBe(7);
    expect(seen[0].url).toBe("https://api.github.com/repos/barnes-ngb/block-muncher/issues");
    expect(seen[0].init.method).toBe("POST");
    expect(seen[0].init.redirect).toBe("manual");
    expect((seen[0].init.headers as Record<string, string>).Authorization).toBe("Bearer TEST-TOKEN-VALUE");
    expect(String(seen[0].init.body)).not.toContain("TEST-TOKEN-VALUE");
  });

  it("calls a clean 4xx definite, and everything uncertain ambiguous", async () => {
    for (const status of [401, 403, 404, 422, 429]) {
      const { port } = portWith(() => ({ status, json: { message: "no" } }));
      await expect(port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhDefiniteError);
    }
    for (const status of [500, 502, 503, 408, 302, 301]) {
      const { port } = portWith(() => ({ status, json: {} }));
      await expect(port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhAmbiguousError);
    }
    const down = portWith(() => new Error("socket hang up"));
    await expect(down.port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhAmbiguousError);
    const garbled = portWith(() => ({ status: 201 }));
    await expect(garbled.port.createIssue({ title: "t", body: "b" })).rejects.toBeInstanceOf(GhAmbiguousError);
  });

  it("adds exactly one label per call", async () => {
    const { port, seen } = portWith(() => ({ status: 200, json: [{ name: "kid-request" }] }));
    await port.addLabel(101, "kid-request");
    expect(seen).toHaveLength(1);
    expect(seen[0].url).toBe("https://api.github.com/repos/barnes-ngb/block-muncher/issues/101/labels");
    expect(JSON.parse(String(seen[0].init.body))).toEqual({ labels: ["kid-request"] });
    const refused = portWith(() => ({ status: 403, json: {} }));
    await expect(refused.port.addLabel(101, "kid-request")).rejects.toBeInstanceOf(GhDefiniteError);
  });

  it("reads a missing issue as null and an unreadable one as a failure", async () => {
    expect(await portWith(() => ({ status: 404, json: {} })).port.getIssue(1)).toBeNull();
    await expect(portWith(() => ({ status: 500 })).port.getIssue(1)).rejects.toBeInstanceOf(GhAmbiguousError);
    const got = await portWith(() => ({ status: 200, json: issueJson(5) })).port.getIssue(5);
    expect(got?.labels).toEqual(["kid-request"]);
  });

  it("looks up its own issue by marker among the bot's issues, skipping pull requests", async () => {
    const marker = "bmask-000000000000000000000001";
    const rows = [
      { ...issueJson(1, "other"), },
      { ...issueJson(2, `a\nRequest: ${marker}`), pull_request: {} },
      issueJson(3, `a\nRequest: ${marker}`),
    ];
    const { port, seen } = portWith(() => ({ status: 200, json: rows }));
    const hit = await port.findBotIssueByMarker(marker, "2026-11-21T00:00:00.000Z");
    expect(hit.kind === "found" && hit.issue.number).toBe(3);
    expect(seen[0].url).toContain("creator=bm-ask-bot");
    const none = await portWith(() => ({ status: 200, json: [rows[0]] })).port.findBotIssueByMarker(marker, "x");
    expect(none.kind).toBe("absent");
    const dup = await portWith(() => ({ status: 200, json: [rows[2], rows[2]] })).port.findBotIssueByMarker(marker, "x");
    expect(dup.kind).toBe("unavailable");
    const broken = await portWith(() => ({ status: 500 })).port.findBotIssueByMarker(marker, "x");
    expect(broken.kind).toBe("unavailable");
  });

  it("will not trust a run count it could not read in full", async () => {
    const run = (i: number) => ({ created_at: `2026-11-2${i}T00:00:00Z`, status: "completed" });
    const full = await portWith(() => ({ status: 200, json: { total_count: 2, workflow_runs: [run(1), run(2)] } })).port.listWorkflowRuns("x");
    expect(full.complete).toBe(true);
    expect(full.runs).toHaveLength(2);
    const more = await portWith(() => ({ status: 200, json: { total_count: 9, workflow_runs: [run(1)] } })).port.listWorkflowRuns("x");
    expect(more.complete).toBe(false);
    await expect(
      portWith(() => ({ status: 200, json: { nope: true } })).port.listWorkflowRuns("x"),
    ).rejects.toBeInstanceOf(GhAmbiguousError);
  });

  describe("Raw bytes", () => {
    const url = `https://raw.githubusercontent.com/barnes-ngb/block-muncher/${commitOf(1)}/previews/x/game.bin`;

    it("returns the exact bytes", async () => {
      const { port } = portWith(() => ({ status: 200, chunks: [new Uint8Array([1, 2]), new Uint8Array([3])] }));
      expect(await port.fetchRaw(url, RAW_MAX_BYTES)).toEqual({ kind: "ok", bytes: new Uint8Array([1, 2, 3]) });
    });

    it("never fetches a foreign host, another repository, or a URL with a query", async () => {
      const { port, fetchImpl } = portWith(() => ({ status: 200, chunks: [new Uint8Array([1])] }));
      for (const bad of [
        "https://evil.example/x",
        "https://raw.githubusercontent.com/someone/else/main/x.bin",
        `${url}?token=1`,
        `${url}#frag`,
        "http://raw.githubusercontent.com/barnes-ngb/block-muncher/x",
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

describe("storage: no rule, index or migration — the global deny IS the access control", () => {
  const rules = readFileSync(fileURLToPath(new URL("../../../firestore.rules", import.meta.url)), "utf8");

  it("ends in a global deny and never names the new top-level collections", () => {
    expect(rules).toMatch(/match \/\{document=\*\*\} \{\s*allow read, write: if false;/);
    for (const name of [GRANTS, OWNERS, REQUESTS]) expect(rules).not.toContain(name);
  });

  it("keeps the collections top-level, never under a family a browser can write", () => {
    for (const name of [GRANTS, OWNERS, REQUESTS]) expect(name).not.toContain("/");
  });
});
