import { test } from "node:test";
import assert from "node:assert/strict";
import { feedbackLinks, POLL_OPTIONS, sendPoll, validatePoll, type Fetch } from "../src/index.js";

test("feedback: validates answers against the options", () => {
  assert.doesNotThrow(() => validatePoll({ price: "eur5" }));
  assert.doesNotThrow(() => validatePoll({ next: "google-play" }));
  assert.throws(() => validatePoll({}), /at least one answer/);
  assert.throws(() => validatePoll({ price: "100" }), /--price must be one of: free-only, eur3, eur5, eur10, company/);
  assert.throws(() => validatePoll({ next: "android" }), /--next must be one of/);
});

test("feedback: sends only the chosen options and the source", async () => {
  const calls: { url: string; body: unknown }[] = [];
  const fetch: Fetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(String(init?.body)) });
    return new Response('{"ok":true}', { status: 200 });
  };
  await sendPoll({ price: "company", next: "web" }, { fetch, source: "cli" });
  assert.equal(calls[0]!.url, "https://shelfready.dev/api/poll");
  assert.deepEqual(calls[0]!.body, { price: "company", next: "web", source: "cli" });
  await sendPoll({ next: "chrome" }, { fetch, source: "mcp" });
  assert.deepEqual(calls[1]!.body, { next: "chrome", source: "mcp" });
});

test("feedback: readable errors from the server and the network", async () => {
  await assert.rejects(sendPoll({ price: "eur5" }, { source: "cli", fetch: async () => new Response('{"error":"Too many answers in a minute."}', { status: 429 }) }), /Too many answers/);
  await assert.rejects(sendPoll({ price: "eur5" }, { source: "cli", fetch: async () => { throw new Error("offline"); } }), /Couldn't reach shelfready.dev/);
});

test("feedback: prefilled GitHub links", () => {
  const idea = new URL(feedbackLinks.idea("Support Google Play", "Data safety form"));
  assert.equal(idea.pathname, "/halfbatch-studio/shelfready/discussions/new");
  assert.equal(idea.searchParams.get("category"), "ideas");
  assert.equal(idea.searchParams.get("title"), "Support Google Play");
  assert.equal(new URL(feedbackLinks.sdk("Branch")).searchParams.get("template"), "sdk-request.yml");
  assert.equal(new URL(feedbackLinks.wrongResult("trader warning")).searchParams.get("title"), "Wrong result: trader warning");
  assert.ok(Object.keys(POLL_OPTIONS.next).includes("google-play"));
});
