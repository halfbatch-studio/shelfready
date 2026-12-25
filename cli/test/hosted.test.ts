import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { hostedPages, hostedPayload, publishHosted, readFacts, readHosted, renderPages } from "../src/index.js";

const KIPPLE = join(dirname(fileURLToPath(import.meta.url)), "../../examples/kipple/shelfready.yaml");
const kipple = () => readFacts(KIPPLE).facts;
const TOKEN = "shelf_test-token-0000000001";

test("only what the public pages show leaves the machine", () => {
  const sent = JSON.stringify(hostedPayload(kipple()));
  for (const secret of ["com.viktorm", "NSPrivacyAccessedAPI", "asc-app-info", "halfbatch.studio/kipple"]) assert.ok(!sent.includes(secret), secret);
});

test("hosted pages say the same as shelf pages", () => {
  const facts = kipple();
  const base = "https://kipple.shelfready.dev/";
  const { facts: read, problems } = readHosted(JSON.parse(JSON.stringify(hostedPayload(facts))));
  assert.deepEqual(problems, []);
  assert.deepEqual(
    hostedPages(read, base).map((p) => p.markdown),
    renderPages({ ...facts, pages: { ...facts.pages, baseURL: base } }).map((p) => p.markdown),
  );
});

test("nothing is sent without a token, with missing details, or in the clear", async () => {
  const fetch = async (): Promise<Response> => assert.fail("must not send");
  await assert.rejects(publishHosted(kipple(), { fetch }), /invite-only/);
  await assert.rejects(publishHosted(kipple(), { fetch, token: TOKEN, endpoint: "http://example.com/" }), /https/);
  const trader = kipple();
  trader.publisher.trader = true;
  await assert.rejects(publishHosted(trader, { fetch, token: TOKEN }), /legal name[\s\S]*business address/);
});
