// Turns the generated Markdown into the page visitors see. Developers write parts of that Markdown (privacy notes, FAQ answers),
// so raw HTML is shown as text, images are off, and links can only be https, http, mailto or tel.
import MarkdownIt from "markdown-it";

const md = new MarkdownIt({ html: false, linkify: false, typographer: false }).disable("image");
md.validateLink = (url) => /^(https?:\/\/|mailto:|tel:)/i.test(url.trim());

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export const CSS = `
:root { color-scheme: light dark; --bg: #fff; --ink: #1c2740; --muted: #566079; --rule: #d9dde6; --link: #1f55b5; }
@media (prefers-color-scheme: dark) { :root { --bg: #12161f; --ink: #e7eaf1; --muted: #a3acc0; --rule: #303848; --link: #8fb4ff; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 1.0625rem/1.6 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; overflow-wrap: break-word; }
header, main, footer { max-width: 42rem; margin: 0 auto; padding: 0 20px; }
header { padding-top: 20px; display: flex; flex-wrap: wrap; gap: 4px 20px; align-items: baseline; }
header .app { font-weight: 700; color: var(--ink); text-decoration: none; margin-right: auto; }
header a { padding: 8px 0; }
main { padding-top: 24px; padding-bottom: 40px; }
h1 { font-size: 1.9rem; line-height: 1.2; margin: 0 0 16px; text-wrap: balance; }
h2 { font-size: 1.25rem; line-height: 1.3; margin: 36px 0 8px; }
p, ul, ol { margin: 0 0 14px; }
li { margin: 0 0 6px; }
a { color: var(--link); text-underline-offset: 2px; }
a:focus-visible { outline: 2px solid var(--link); outline-offset: 3px; border-radius: 2px; }
code { font: 0.92em ui-monospace, Menlo, Consolas, monospace; }
hr { border: 0; border-top: 1px solid var(--rule); margin: 32px 0 16px; }
.table { overflow-x: auto; margin: 0 0 16px; }
table { border-collapse: collapse; width: 100%; font-size: 0.95rem; }
th, td { text-align: left; vertical-align: top; padding: 8px 12px 8px 0; border-bottom: 1px solid var(--rule); }
.links { list-style: none; padding: 0; }
footer { border-top: 1px solid var(--rule); padding-top: 14px; padding-bottom: 32px; color: var(--muted); font-size: 0.875rem; }
footer a { color: inherit; }
`;

const render = (markdown) => md.render(markdown).replace(/<table>/g, '<div class="table"><table>').replace(/<\/table>/g, "</table></div>");

const NAV = { privacy: "Privacy", support: "Support", impressum: "Impressum" };

function shell({ title, lang = "en", appName, nav = "", body, report }) {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="stylesheet" href="/style.css">
</head>
<body>
${appName ? `<header><a class="app" href="/">${esc(appName)}</a>${nav}</header>` : ""}
<main>
${body}
</main>
<footer>Hosted by <a href="https://shelfready.dev">ShelfReady</a>.${report ? ` <a href="mailto:hello@shelfready.dev?subject=${encodeURIComponent(`Problem with ${report}`)}">Report a problem with this page</a>` : ""}</footer>
</body>
</html>
`;
}

/** @param {{ names: string[], impressumURL: string }} site which pages exist */
function links({ names, impressumURL }, current) {
  const list = names.map((n) => ({ href: `/${n}/`, label: NAV[n] ?? n, current: n === current }));
  if (impressumURL && !names.includes("impressum")) list.push({ href: impressumURL, label: NAV.impressum, current: false });
  return list.map((l) => `<a href="${esc(l.href)}"${l.current ? ' aria-current="page"' : ""}>${esc(l.label)}</a>`);
}

export function legalPage({ page, appName, names, impressumURL, host }) {
  // The trader's Impressum is in German; everything else is in English.
  const lang = page.name === "impressum" && page.markdown.startsWith("# Impressum") ? "de" : "en";
  return shell({ title: page.title, lang, appName, nav: links({ names, impressumURL }, page.name).join(" "), body: render(page.markdown), report: host });
}

export function startPage({ appName, names, impressumURL, host }) {
  const items = links({ names, impressumURL }).map((l) => `<li>${l}</li>`).join("\n");
  return shell({ title: appName, body: `<h1>${esc(appName)}</h1>\n<ul class="links">\n${items}\n</ul>`, report: host });
}

export const messagePage = (title, text) => shell({ title, body: `<h1>${esc(title)}</h1>\n<p>${esc(text)}</p>` });
