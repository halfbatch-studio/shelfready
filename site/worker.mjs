// shelfready.dev: static pages from ./dist, plus two API routes.
// /api/check?app=<App Store link or ID>: the same check as `shelf listing`, as JSON. Results are cached for an hour per app.
//   Each fresh check adds anonymous counts (which checks passed or failed) to Analytics Engine: never the app, never the visitor.
// /api/waitlist (POST): the hosted-version waitlist. Stores the email, the price answer and an optional note in KV, with consent.
import { appIdFrom, checkListing } from "../cli/dist/core/listing.js";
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

const PRICES = new Set(["free-only", "3", "5", "10", "company"]);
const EMAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[^\s@<>()[\]\\,;:"]{1,190}\.[a-z]{2,24}$/i;

async function waitlist(request, env) {
  const wantsHTML = !(request.headers.get("accept") ?? "").includes("application/json");
  const done = (ok, message, status = ok ? 200 : 400) =>
    wantsHTML
      ? new Response(null, { status: 303, headers: { location: ok ? "/?joined=1#hosted" : `/?waitlist-error=${encodeURIComponent(message)}#hosted` } })
      : json(ok ? { ok: true } : { error: message }, status);

  const type = request.headers.get("content-type") ?? "";
  let data;
  try {
    data = type.includes("application/json") ? await request.json() : Object.fromEntries(await request.formData());
  } catch {
    return done(false, "Couldn't read the form. Try again.");
  }
  // A field people don't see; bots fill it in. Pretend it worked.
  if (String(data.website ?? "").trim()) return done(true);
  if (await limited(request, env, "waitlist")) return done(false, "Too many tries in a minute. Wait a moment and try again.", 429);

  const email = String(data.email ?? "").trim().toLowerCase();
  const price = String(data.price ?? "");
  const note = String(data.note ?? "").trim().slice(0, 500);
  if (!EMAIL.test(email) || email.length > 254) return done(false, "That email address doesn't look right.");
  if (data.consent !== "yes" && data.consent !== true && data.consent !== "on") return done(false, "Tick the box so we may email you once when it's ready.");
  if (price && !PRICES.has(price)) return done(false, "Pick one of the price options.");
  if (!env.WAITLIST) return done(false, "The waitlist isn't set up yet. Email hello@shelfready.dev instead.", 503);

  await env.WAITLIST.put(`waitlist:${email}`, JSON.stringify({ email, price: price || null, note: note || null, consent: "Email me once when hosted ShelfReady is ready.", at: new Date().toISOString() }));
  count(env, "waitlist", ["waitlist", price || "no-answer"]);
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
    if (pathname === "/api/waitlist") {
      if (request.method !== "POST") return json({ error: "Use POST." }, 405);
      return waitlist(request, env);
    }
    if (pathname.startsWith("/api/")) return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
