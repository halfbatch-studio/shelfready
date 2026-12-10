// Last build step: give every page the same set of head tags (canonical, Open Graph, share image,
// theme colour, touch icon) and mark the current page in the menu. Pages are written by several
// modules; doing it once here keeps them consistent.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const attr = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return htmlFiles(p);
    return name.endsWith(".html") && name !== "404.html" ? [p] : [];
  });
}

// Which menu link is "you are here" for a path.
const SECTIONS = [["/guides/", "/guides/"], ["/sdks/", "/sdks/"], ["/check/", "/check/"]];

export function finalizeMeta(dist, site, { homeJsonLd } = {}) {
  for (const file of htmlFiles(dist)) {
    const path = "/" + relative(dist, file).split(sep).join("/").replace(/index\.html$/, "");
    let html = readFileSync(file, "utf8");

    // Drop tags this step owns, so pages that set some of them don't end up with duplicates.
    html = html
      .replace(/\n?<link rel="(canonical|icon|apple-touch-icon)"[^>]*>/g, "")
      .replace(/\n?<meta (property="og:[^"]*"|name="twitter:[^"]*"|name="theme-color")[^>]*>/g, "");

    const title = decode(html.match(/<title>([^<]*)<\/title>/)[1]);
    const description = decode(html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "");
    const url = site + path;
    const isArticle = path.startsWith("/guides/") && path !== "/guides/";
    const tags = [
      `<link rel="canonical" href="${url}">`,
      `<link rel="icon" href="/favicon.svg" type="image/svg+xml">`,
      `<link rel="apple-touch-icon" href="/apple-touch-icon.png">`,
      `<meta name="theme-color" content="#F3F5F7" media="(prefers-color-scheme: light)">`,
      `<meta name="theme-color" content="#141B2B" media="(prefers-color-scheme: dark)">`,
      `<meta property="og:site_name" content="ShelfReady">`,
      `<meta property="og:type" content="${isArticle ? "article" : "website"}">`,
      `<meta property="og:title" content="${attr(title.replace(/ · ShelfReady$/, ""))}">`,
      `<meta property="og:description" content="${attr(description)}">`,
      `<meta property="og:url" content="${url}">`,
      `<meta property="og:image" content="${site}/og.png">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:image:alt" content="ShelfReady: is your app shelf-ready? The App Store go-live checklist for indie iOS apps.">`,
      `<meta name="twitter:card" content="summary_large_image">`,
    ];
    // Speculation rules: browsers that support them load a page in the background when you hover or
    // press its link, so it opens instantly. Never the API or check results (those would run a check).
    tags.push(`<script type="speculationrules">${JSON.stringify({ prerender: [{ where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/api/*" } }, { not: { href_matches: "/check/*" } }] }, eagerness: "moderate" }] })}</script>`);
    if (path === "/" && homeJsonLd) tags.push(`<script type="application/ld+json">${JSON.stringify(homeJsonLd)}</script>`);
    html = html.replace(/(<meta name="viewport"[^>]*>)/, `$1\n${tags.join("\n")}`);

    const current = SECTIONS.find(([prefix]) => path.startsWith(prefix))?.[1];
    if (current) html = html.replace(`<a href="${current}">`, `<a href="${current}" aria-current="page">`);

    writeFileSync(file, html);
  }
}
