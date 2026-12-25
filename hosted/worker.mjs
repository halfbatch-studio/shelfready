// api.shelfready.dev: PUT /v1/pages with an app's token publishes its pages (`shelf publish --hosted`).
// <app>.shelfready.dev: serves them. Pages are rendered from ShelfReady's templates only: no uploads, no custom HTML, no scripts.
// No cookies, no analytics, no visitor data stored.
import { externalImpressum, HOSTED_MAX_BYTES, hostedPages, readHosted } from "../cli/dist/core/hosted.js";
import { useKnowledgeBase } from "../cli/dist/core/knowledge.js";
import kb from "./dist/kb.json";
import { CSS, legalPage, messagePage, startPage } from "./html.mjs";
import { RESERVED } from "./slugs.mjs";

useKnowledgeBase(kb);

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers } });

const SECURITY = {
  "content-security-policy": "default-src 'none'; style-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};
const html = (body, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": status === 200 ? "public, max-age=300" : "no-store", ...SECURITY } });

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Read the body, giving up as soon as it passes the limit. Returns undefined when it's too large. */
async function readLimited(request, limit) {
  if (!request.body) return "";
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(value);
  }
  return new Blob(chunks).text();
}

async function publish(request, env, url) {
  if (env.PUBLISH_LIMIT) {
    const { success } = await env.PUBLISH_LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" });
    if (!success) return json({ error: "Too many publishes in a minute. Wait a moment and try again." }, 429, { "retry-after": "60" });
  }
  const token = /^Bearer (\S{20,200})$/.exec(request.headers.get("authorization") ?? "")?.[1];
  const app = token && (await env.DB.prepare("SELECT slug, status, current_version FROM apps WHERE token_hash = ?").bind(await sha256(token)).first());
  if (!app || app.status === "removed") return json({ error: "This token isn't valid. Check SHELFREADY_TOKEN." }, 401);
  if (app.status !== "active") return json({ error: `${app.slug}.${env.BASE_HOST} is suspended. Write to hello@shelfready.dev.` }, 403);

  const body = await readLimited(request, HOSTED_MAX_BYTES);
  if (body === undefined) return json({ error: `Too large: the limit is ${HOSTED_MAX_BYTES / 1000} KB.` }, 413);
  let input;
  try {
    input = JSON.parse(body);
  } catch {
    return json({ error: "The request isn't valid JSON." }, 400);
  }
  const { facts, problems } = readHosted(input);
  if (problems.length) return json({ error: "Not published. Fix this in shelfready.yaml first:", problems }, 422);

  const local = env.BASE_HOST === "localhost";
  const base = `${local ? "http" : "https"}://${app.slug}.${env.BASE_HOST}${local && url.port ? `:${url.port}` : ""}/`;
  const pages = hostedPages(facts, base);
  const impressumURL = externalImpressum(facts);
  const hash = await sha256(JSON.stringify([facts.app.name, impressumURL, pages.map((p) => [p.name, p.title, p.markdown])]));
  const result = (version, changed, notes = []) =>
    json({ url: base, version, changed, pages: pages.map((p) => ({ name: p.name, title: p.title, url: base + p.path })), notes });

  const live = await env.DB.prepare(
    "SELECT v.hash, v.policy_updated, p.markdown FROM versions v LEFT JOIN pages p ON p.slug = v.slug AND p.version = v.version AND p.name = 'privacy' WHERE v.slug = ? AND v.version = ?",
  ).bind(app.slug, app.current_version).first();
  if (live?.hash === hash) return result(app.current_version, false);

  const notes = [];
  const privacy = pages.find((p) => p.name === "privacy").markdown;
  if (live && live.markdown !== privacy && live.policy_updated === facts.pages.policyUpdated) {
    notes.push(`The privacy policy changed, but its date is still ${facts.pages.policyUpdated}. Update pages.policyUpdated and publish again.`);
  }
  const version = app.current_version + 1;
  try {
    // One transaction: visitors see either the old version or the whole new one.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO versions (slug, version, app_name, policy_updated, impressum_url, hash) VALUES (?, ?, ?, ?, ?, ?)")
        .bind(app.slug, version, facts.app.name, facts.pages.policyUpdated, impressumURL, hash),
      ...pages.map((p) => env.DB.prepare("INSERT INTO pages (slug, version, name, title, markdown) VALUES (?, ?, ?, ?, ?)").bind(app.slug, version, p.name, p.title, p.markdown)),
      env.DB.prepare("UPDATE apps SET current_version = ? WHERE slug = ?").bind(version, app.slug),
    ]);
  } catch (e) {
    if (/UNIQUE|constraint/i.test(String(e))) return json({ error: "Another publish for this app was running. Try again." }, 409);
    throw e;
  }
  return result(version, true, notes);
}

async function api(request, env, url) {
  if (url.pathname !== "/v1/pages") return json({ error: "Not found." }, 404);
  if (request.method !== "PUT") return json({ error: "Use PUT." }, 405, { allow: "PUT" });
  return publish(request, env, url);
}

async function site(request, env, url, slug) {
  if (request.method !== "GET" && request.method !== "HEAD") return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  if (url.pathname === "/style.css") return new Response(CSS, { headers: { "content-type": "text/css; charset=utf-8", "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" } });

  const { results } = await env.DB.prepare(
    `SELECT v.app_name, v.impressum_url, p.name, p.title, p.markdown FROM apps a
     JOIN versions v ON v.slug = a.slug AND v.version = a.current_version
     JOIN pages p ON p.slug = a.slug AND p.version = a.current_version
     WHERE a.slug = ? AND a.status = 'active'`,
  ).bind(slug).all();
  if (!results.length) return html(messagePage("Nothing here yet", "No app has published pages at this address."), 404);

  const order = ["privacy", "support", "impressum"];
  const names = order.filter((n) => results.some((r) => r.name === n));
  const info = { appName: results[0].app_name, impressumURL: results[0].impressum_url, names, host: url.hostname };
  if (url.pathname === "/") return html(startPage(info));
  const name = url.pathname.replace(/^\/|\/$/g, "");
  const page = results.find((r) => r.name === name);
  if (!page) return html(messagePage("Page not found", `${info.appName} has no page at this address.`), 404);
  if (!url.pathname.endsWith("/")) return new Response(null, { status: 308, headers: { location: `/${name}/` } });
  return html(legalPage({ ...info, page }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const suffix = `.${env.BASE_HOST}`;
    const slug = url.hostname.endsWith(suffix) ? url.hostname.slice(0, -suffix.length) : "";
    try {
      if (slug === "api") return await api(request, env, url);
      // Local development only: subdomains of localhost work in browsers, but not in every terminal.
      if (env.BASE_HOST === "localhost" && url.hostname === "localhost") return await api(request, env, url);
      if (slug === "www") return Response.redirect(`https://${env.BASE_HOST}${url.pathname}${url.search}`, 301);
      if (!slug || RESERVED.has(slug)) return html(messagePage("Nothing here", "This address isn't in use."), 404);
      return await site(request, env, url, slug);
    } catch (e) {
      console.error(e);
      return slug === "api" ? json({ error: "Something went wrong on our side. Your live pages haven't changed; try again." }, 500) : html(messagePage("Something went wrong", "Try again in a minute."), 500);
    }
  },
};
