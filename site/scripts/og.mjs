// Draws assets/og.png (1200×630 share image) and assets/apple-touch-icon.png (180×180).
// Run after a build, so the fonts are in dist/:  npx -y -p playwright@1 node scripts/og.mjs
// (Needs a Chromium: npx playwright install chromium.) The PNGs are committed; the site build only copies them.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = join(dirname(fileURLToPath(import.meta.url)), "..");
const font = (f) => `data:font/woff2;base64,${readFileSync(join(here, "dist/fonts", f)).toString("base64")}`;
const MARK = `<svg viewBox="0 0 32 32"><rect x="3" y="6" width="26" height="20" rx="2" fill="#C8A574"/><path d="M9 16l5 5 9-10" stroke="#1C2740" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const TICK = `<svg viewBox="0 0 20 20"><rect x="1" y="1" width="18" height="18" rx="4" fill="#2E7D5B"/><path d="M5.5 10.5l3 3 6-7" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BOX = `<svg viewBox="0 0 20 20"><rect x="1.5" y="1.5" width="17" height="17" rx="4" fill="none" stroke="#5E6A82" stroke-width="1.6"/></svg>`;

const base = `
@font-face { font-family: Archivo; src: url(${font("archivo.woff2")}); font-weight: 100 900; font-stretch: 62% 125%; }
@font-face { font-family: Serif; src: url(${font("source-serif-4.woff2")}); font-weight: 200 900; }
* { box-sizing: border-box; margin: 0; }
body { background: #F3F5F7; color: #1C2740; font-family: Archivo; }`;

const og = `<!doctype html><html><head><style>${base}
body { width: 1200px; height: 630px; padding: 64px 72px; display: grid; grid-template-columns: 600px 1fr; gap: 48px; align-items: center; }
.brand { display: flex; align-items: center; gap: 14px; font: 650 30px Archivo; font-stretch: 112%; }
.brand svg { width: 44px; height: 44px; }
h1 { font: 850 78px/0.98 Archivo; font-stretch: 125%; letter-spacing: -0.02em; margin: 34px 0 26px; }
p { font: 400 29px/1.4 Serif; max-width: 19em; }
.url { margin-top: 34px; font: 600 25px Archivo; color: #5E6A82; }
.url b { color: #1C2740; font-weight: 650; }
.slip { background: #fff; border-radius: 10px; box-shadow: 0 18px 40px rgba(28,39,64,.12); overflow: hidden; transform: rotate(1.2deg); }
.tape { height: 16px; background: repeating-linear-gradient(90deg, #C8A574 0 20px, #B8945F 20px 22px); }
.head { display: flex; justify-content: space-between; padding: 20px 24px 16px; border-bottom: 2px dashed #D9DEE6; font: 600 21px Archivo; }
.head span { color: #5E6A82; font-weight: 500; }
ul { list-style: none; padding: 6px 24px 12px; }
li { display: flex; align-items: center; gap: 14px; padding: 14px 0; border-bottom: 1px solid #D9DEE6; font: 500 21px Archivo; white-space: nowrap; }
li:last-child { border-bottom: 0; }
li svg { width: 26px; height: 26px; flex: none; }
</style></head><body>
<div>
  <div class="brand">${MARK}ShelfReady</div>
  <h1>Is your app shelf‑ready?</h1>
  <p>Privacy manifests, App Privacy answers, policy, Impressum and EU trader status, checked before you submit.</p>
  <div class="url"><b>shelfready.dev</b> · free CLI and MCP server</div>
</div>
<div class="slip"><div class="tape"></div>
  <div class="head">shelf checklist <span>13 of 18</span></div>
  <ul>
    <li>${TICK}Privacy manifests in every target</li>
    <li>${TICK}App Privacy matches SDKs</li>
    <li>${TICK}Privacy policy live and current</li>
    <li>${TICK}Impressum in the app</li>
    <li>${BOX}EU trader status declared</li>
  </ul>
</div>
</body></html>`;

const icon = `<!doctype html><html><head><style>${base}
body { width: 180px; height: 180px; display: grid; place-items: center; }
svg { width: 140px; height: 140px; }
</style></head><body>${MARK}</body></html>`;

const browser = await chromium.launch();
for (const [htmlDoc, w, h, out] of [[og, 1200, 630, "og.png"], [icon, 180, 180, "apple-touch-icon.png"]]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(htmlDoc);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(join(here, "assets", out), await page.screenshot({ type: "png" }));
  console.log(`Wrote assets/${out}`);
}
await browser.close();
