// shelfready.dev: static pages from ./dist, plus two API routes.
// /api/check?app=<App Store link or ID>: the same check as `shelf listing`, as JSON. Results are cached for an hour per app.
//   Each fresh check adds anonymous counts (which checks passed or failed) to Analytics Engine: never the app, never the visitor.
// /api/poll (POST): two optional questions (what hosted ShelfReady is worth, which store next), from the site, the CLI or the MCP server.
//   Only the chosen options are counted. No email, no free text, nothing about the person.
import { appIdFrom, checkListing } from "../cli/dist/core/listing.js";
import { POLL_OPTIONS } from "../cli/dist/core/feedback.js";
import kb from "./dist/kb.json";

const CACHE_SECONDS = 3600;
const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", "cache-control": status === 200 ? `public, max-age=${CACHE_SECONDS}` : "no-store", ...extra },
  });

/** Anonymous counters. Blobs hold only rule names, levels and answer choices; indexes group them. */
function count(env, index, blobs, doubles = [1]) {
  try {
    env.STATS?.writeDataPoint({ indexes: [index], blobs, doubles });
  } catch {
    // Counting must never break a request.
  }
}

async function limited(request, env, prefix) {
  if (!env.CHECK_LIMIT) return false;
  const { success } = await env.CHECK_LIMIT.limit({ key: `${prefix}:${request.headers.get("cf-connecting-ip") ?? "unknown"}` });
  return !success;
}

async function check(request, env, ctx) {
  const url = new URL(request.url);
  const input = url.searchParams.get("app") ?? "";
  const id = appIdFrom(input);
  if (!id) return json({ error: "Paste an App Store link (apps.apple.com/…/id123456789) or the app's numeric ID." }, 400);
  const cacheKey = new Request(`${url.origin}/api/check?app=${id}`);
  const cache = caches.default;
  const hit = await cache.match(cacheKey);
  if (hit && !url.searchParams.has("fresh")) return hit;
  // Abuse protection, not spam: each fresh check fetches Apple plus three of the developer's pages. Cached answers above don't count.
  // Per visitor IP and per Cloudflare location (approximate by design); generous enough for shared office IPs.
  if (await limited(request, env, "check")) return json({ error: "Too many checks in a minute. Wait a moment and try again." }, 429, { "retry-after": "60" });
  try {
    const report = await checkListing(id, { fetch: (u, init) => fetch(u, init), kb });
    const worst = report.findings.some((f) => f.level === "error") ? "error" : report.findings.some((f) => f.level === "warn") ? "warn" : "ok";
    count(env, "check", ["check", worst, report.app.trader === null ? "unknown" : report.app.trader ? "trader" : "non-trader"], [report.passed, report.total]);
    for (const f of report.findings) count(env, "finding", ["finding", f.rule, f.level]);
    const res = json(report);
    ctx.waitUntil(cache.put(cacheKey, res.clone()));
    return res;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const notFound = /No app with ID/.test(message);
    count(env, "check", ["check-failed", notFound ? "not-found" : "upstream"]);
    return json({ error: message }, notFound ? 404 : 502);
  }
}

// The poll: two optional questions, answered on the website, with `shelf feedback` or the MCP tool. Options live in the CLI core.
const POLL = { price: new Set(Object.keys(POLL_OPTIONS.price)), next: new Set(Object.keys(POLL_OPTIONS.next)) };

async function poll(request, env) {
  const wantsHTML = !(request.headers.get("accept") ?? "").includes("application/json");
  const done = (ok, message, status = ok ? 200 : 400) =>
    wantsHTML
      ? new Response(null, { status: 303, headers: { location: ok ? "/?answered=1#hosted" : `/?poll-error=${encodeURIComponent(message)}#hosted` } })
      : json(ok ? { ok: true } : { error: message }, status);
  let data;
  try {
    const type = request.headers.get("content-type") ?? "";
    data = type.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return done(false, "Couldn't read the answers. Try again.");
  }
  if (String(data.website ?? "").trim()) return done(true); // honeypot: bots fill in the hidden field
  const price = String(data.price ?? "");
  const next = String(data.next ?? "");
  if (!price && !next) return done(false, "Pick an answer first.");
  if ((price && !POLL.price.has(price)) || (next && !POLL.next.has(next))) return done(false, "Pick one of the options.");
  if (await limited(request, env, "poll")) return done(false, "Too many answers in a minute. Wait a moment and try again.", 429);
  const source = String(data.source ?? "") === "cli" ? "cli" : String(data.source ?? "") === "mcp" ? "mcp" : "web";
  if (price) count(env, "poll", ["price", price, source]);
  if (next) count(env, "poll", ["next", next, source]);
  return done(true);
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === "/api/check") {
      if (request.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "GET" } });
      if (request.method !== "GET") return json({ error: "Use GET." }, 405);
      return check(request, env, ctx);
    }
    if (pathname === "/api/poll") {
      if (request.method === "OPTIONS") return new Response(null, { headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type" } });
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      return poll(request, env);
    }
    if (pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
