// Runs the bundled Worker in workerd with a real local D1 database, and publishes with the real CLI.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { fileURLToPath } from "node:url";
import { Miniflare } from "miniflare";
import { checkOnline, hostedPayload, readFacts } from "../../cli/dist/index.js";
import { slugProblem } from "../slugs.mjs";

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const KIPPLE = here("../../examples/kipple");
const CLI = here("../../cli/dist/cli.js");
const TOKEN = "shelf_test-token-for-kipple-0001";
const OTHER = "shelf_test-token-for-other-0002";
const hash = (t) => createHash("sha256").update(t).digest("hex");

const options = (extra = {}) => ({
  modules: true,
  script: readFileSync(here("../.bundle/worker.js"), "utf8"),
  compatibilityDate: "2026-06-01",
  compatibilityFlags: ["nodejs_compat"],
  bindings: { BASE_HOST: "shelfready.dev" },
  d1Databases: ["DB"],
  ...extra,
});
let mf, db;
const get = (url, init) => mf.dispatchFetch(url, { redirect: "manual", ...init });
const put = (body, token = TOKEN) =>
  get("https://api.shelfready.dev/v1/pages", { method: "PUT", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: typeof body === "string" ? body : JSON.stringify(body) });
const kipple = () => structuredClone(hostedPayload(readFacts(join(KIPPLE, "shelfready.yaml")).facts));

async function reset(database) {
  for (const t of ["pages", "versions", "apps"]) await database.prepare(`DROP TABLE IF EXISTS ${t}`).run();
  const sql = readFileSync(here("../migrations/0001_init.sql"), "utf8").replace(/^--.*$/gm, "");
  for (const s of sql.split(";").map((x) => x.trim()).filter(Boolean)) await database.prepare(s).run();
  for (const [slug, token] of [["kipple", TOKEN], ["other", OTHER]]) await database.prepare("INSERT INTO apps (slug, token_hash) VALUES (?, ?)").bind(slug, hash(token)).run();
}

before(async () => {
  mf = new Miniflare(options());
  db = await mf.getD1Database("DB");
});
beforeEach(() => reset(db));
after(() => mf.dispose());

test("publishes and serves the pages", async () => {
  const res = await put(kipple());
  assert.equal(res.status, 200);
  const out = await res.json();
  assert.equal(out.url, "https://kipple.shelfready.dev/");
  assert.equal(out.version, 1);
  assert.deepEqual(out.pages.map((p) => p.url), ["https://kipple.shelfready.dev/privacy/", "https://kipple.shelfready.dev/support/"]);

  const page = await get("https://kipple.shelfready.dev/privacy/");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy"), /default-src 'none'/);
  assert.equal(page.headers.get("set-cookie"), null);
  const html = await page.text();
  assert.match(html, /<h1>kipple privacy policy<\/h1>/);
  assert.match(html, /<strong>your own<\/strong> iCloud Drive/);
  assert.match(html, /href="https:\/\/halfbatch.studio\/impressum\/"/);
  assert.match(await (await get("https://kipple.shelfready.dev/")).text(), /href="\/support\/"/);
});

test("the CLI's own live check passes on hosted pages", async () => {
  await put(kipple());
  const { facts } = readFacts(join(KIPPLE, "shelfready.yaml"));
  facts.pages.baseURL = "https://kipple.shelfready.dev/";
  delete facts.pages.impressumURL;
  facts.publisher.country = "FR";
  const findings = await checkOnline(facts, (u) => get(u));
  assert.deepEqual(findings.map((f) => f.level), ["ok", "ok"], JSON.stringify(findings));
});

test("same content makes no new version; changed content does", async () => {
  await put(kipple());
  const again = await (await put(kipple())).json();
  assert.deepEqual([again.version, again.changed], [1, false]);

  const edited = kipple();
  edited.privacyNotes[0].body += "\n\nA new paragraph.";
  const out = await (await put(edited)).json();
  assert.deepEqual([out.version, out.changed], [2, true]);
  assert.match(out.notes[0], /policyUpdated/);
  assert.match(await (await get("https://kipple.shelfready.dev/privacy/")).text(), /A new paragraph/);
  const { n } = await db.prepare("SELECT COUNT(*) AS n FROM versions WHERE slug = 'kipple'").first();
  assert.equal(n, 2);

  edited.pages.policyUpdated = "2026-12-25";
  assert.deepEqual((await (await put(edited)).json()).notes, []);
});

test("known SDKs show up in the policy, so the knowledge base works in the Worker", async () => {
  const facts = kipple();
  facts.data.packages = ["sentry-cocoa"];
  facts.data.collected = [{ type: "NSPrivacyCollectedDataTypeCrashData", linked: false, tracking: false, purposes: ["NSPrivacyCollectedDataTypePurposeAppFunctionality"] }];
  assert.equal((await put(facts)).status, 200);
  const html = await (await get("https://kipple.shelfready.dev/privacy/")).text();
  assert.match(html, /<strong>Sentry/);
  assert.match(html, /<td>Crash data<\/td>/);
});

test("German traders get a German Impressum, and can't publish without the required details", async () => {
  const facts = kipple();
  facts.pages.impressumURL = "";
  Object.assign(facts.publisher, { trader: true, name: "Erika Mustermann" });
  const refused = await put(facts);
  assert.equal(refused.status, 422);
  const { problems } = await refused.json();
  assert.ok(problems.some((p) => /business address/.test(p)) && problems.some((p) => /contact channel/.test(p)), problems.join());

  Object.assign(facts.publisher, { phone: "+49 30 000000", address: { street: "Musterstraße 1", city: "10115 Berlin", country: "Deutschland" } });
  assert.equal((await put(facts)).status, 200);
  const html = await (await get("https://kipple.shelfready.dev/impressum/")).text();
  assert.match(html, /<html lang="de">/);
  assert.match(html, /Musterstraße 1/);
});

test("developer text can't inject HTML, scripts, images or unsafe links", async () => {
  const facts = kipple();
  facts.app.name = `<script>alert(1)</script>`;
  facts.privacyNotes = [{ heading: `<img src=x onerror=alert(1)>`, body: `<iframe src="https://evil.example"></iframe>\n\n[a](javascript:alert(1)) [b](data:text/html,x) ![c](https://evil.example/t.gif) [ok](https://example.com)` }];
  facts.support.faq = [{ q: `"><svg onload=alert(1)>`, a: "<form action=//evil.example>" }];
  assert.equal((await put(facts)).status, 200);
  for (const path of ["", "privacy/", "support/"]) {
    const html = await (await get(`https://kipple.shelfready.dev/${path}`)).text();
    assert.doesNotMatch(html, /<(script|img|iframe|svg|form)\b/i, path);
    assert.doesNotMatch(html, /href="(javascript|data):/i, path);
  }
  assert.match(await (await get("https://kipple.shelfready.dev/privacy/")).text(), /<a href="https:\/\/example.com">ok<\/a>/);
});

test("refuses bad tokens, bad bodies and wrong types", async () => {
  assert.equal((await put(kipple(), "")).status, 401);
  assert.equal((await put(kipple(), "shelf_wrong-token-000000000")).status, 401);
  assert.equal((await put("{nope")).status, 400);
  assert.equal((await put("x".repeat(200_001))).status, 413);
  for (const body of ["null", "[]", "{}", '{"version":2,"app":[],"publisher":"x","privacyNotes":{},"data":{"packages":[{}]}}']) assert.equal((await put(body)).status, 422, body);
  const facts = kipple();
  facts.pages.impressumURL = "javascript:alert(1)";
  assert.equal((await put(facts)).status, 422);
  assert.equal((await get("https://api.shelfready.dev/v1/pages")).status, 405);
  assert.equal((await get("https://api.shelfready.dev/")).status, 404);
  assert.equal((await get("https://kipple.shelfready.dev/privacy/")).status, 404, "nothing was published");
});

test("a token only ever changes its own app", async () => {
  await put(kipple());
  const facts = kipple();
  facts.app.name = "Other";
  assert.equal((await (await put({ ...facts, slug: "kipple" }, OTHER)).json()).url, "https://other.shelfready.dev/");
  assert.match(await (await get("https://kipple.shelfready.dev/privacy/")).text(), /kipple privacy policy/);
});

test("suspended apps go offline and can't publish", async () => {
  await put(kipple());
  await db.prepare("UPDATE apps SET status = 'suspended' WHERE slug = 'kipple'").run();
  assert.equal((await get("https://kipple.shelfready.dev/privacy/")).status, 404);
  assert.equal((await put(kipple())).status, 403);
});

test("addresses: redirects, unknown and reserved names, methods", async () => {
  await put(kipple());
  const r = await get("https://kipple.shelfready.dev/privacy");
  assert.deepEqual([r.status, r.headers.get("location")], [308, "/privacy/"]);
  assert.equal((await get("https://kipple.shelfready.dev/constructor/")).status, 404);
  assert.equal((await get("https://a.kipple.shelfready.dev/privacy/")).status, 404);
  assert.equal((await get("https://admin.shelfready.dev/")).status, 404);
  assert.equal((await get("https://www.shelfready.dev/check/?a=1")).headers.get("location"), "https://shelfready.dev/check/?a=1");
  assert.equal((await get("https://kipple.shelfready.dev/privacy/", { method: "POST" })).status, 405);
  assert.match(await (await get("https://kipple.shelfready.dev/style.css")).text(), /color-scheme/);
  for (const bad of ["a", "-ab", "ab-", "A1", "api", "xn--abc", "a'b", "a".repeat(41)]) assert.ok(slugProblem(bad), bad);
  assert.equal(slugProblem("kipple"), undefined);
});

test("shelf publish --hosted, end to end", async (t) => {
  const local = new Miniflare(options({ bindings: { BASE_HOST: "localhost" }, host: "localhost", port: 0 }));
  t.after(() => local.dispose());
  await reset(await local.getD1Database("DB"));
  const { port } = await local.ready;
  const repo = mkdtempSync(join(tmpdir(), "shelf-hosted-"));
  cpSync(KIPPLE, repo, { recursive: true });
  const shelf = (args, env = {}) =>
    new Promise((done) => execFile(process.execPath, [CLI, "publish", repo, ...args], { env: { PATH: process.env.PATH, ...env } }, (e, out, err) => done({ code: e?.code ?? 0, text: out + err })));
  const env = { SHELFREADY_TOKEN: TOKEN, SHELFREADY_API: `http://localhost:${port}/v1/pages` };

  assert.equal((await shelf([])).code, 2);
  assert.match((await shelf(["--hosted"])).text, /invite-only beta/);
  const dry = await shelf(["--hosted", "--dry-run"]);
  assert.match(dry.text, /=== \/privacy\/ ===[\s\S]*nothing sent/);

  const live = await shelf(["--hosted"], env);
  assert.equal(live.code, 0, live.text);
  assert.match(live.text, /Published version 1/);
  assert.match(live.text, /set pages.baseURL to http:\/\/kipple.localhost/);
  assert.match((await shelf(["--hosted"], env)).text, /No changes: version 1/);
  assert.doesNotMatch(live.text, /shelf_test/);

  const wrong = await shelf(["--hosted"], { ...env, SHELFREADY_TOKEN: "shelf_wrong-token-000000000" });
  assert.deepEqual([wrong.code, /isn't valid/.test(wrong.text)], [1, true]);
  assert.match((await shelf(["--hosted"], { ...env, SHELFREADY_API: "http://example.com/v1/pages" })).text, /must use https/);

  // A new SDK the YAML doesn't know about stops the publish.
  writeFileSync(join(repo, "Podfile.lock"), "PODS:\n  - Sentry (8.40.0)\n\nDEPENDENCIES:\n  - Sentry\n");
  const drift = await shelf(["--hosted"], env);
  assert.deepEqual([drift.code, /drift\.packages/.test(drift.text)], [1, true], drift.text);
});
