// ITMS email decoder for the ITMS-91053 guide. Runs entirely in the browser: nothing pasted leaves the page.
// Reason codes from Apple's "Describing use of required reason API" (17 reasons in 5 categories, checked 2026-12-10).
// Descriptions are shortened; the guide links to Apple's full wording.

export const REASONS = {
  UserDefaults: {
    label: "User defaults",
    apis: "UserDefaults, @AppStorage",
    reasons: [
      ["CA92.1", "Read and write data only your app can access"],
      ["1C8F.1", "Read and write data shared with apps and extensions in the same App Group"],
      ["AC6B.1", "Read managed app configuration from MDM, or write feedback for MDM"],
    ],
    sdkOnly: [["C56D.1", "An SDK wrapping user defaults, called only by the app"]],
  },
  FileTimestamp: {
    label: "File timestamps",
    apis: "creation and modification dates, stat, getattrlist",
    reasons: [
      ["C617.1", "Timestamps, size or metadata of files inside your app, App Group or CloudKit container"],
      ["3B52.1", "Metadata of files the user gave you access to, such as with a document picker"],
      ["DDA9.1", "Show file timestamps to the user (the data may not leave the device)"],
    ],
    sdkOnly: [["0A2A.1", "An SDK wrapping file timestamp APIs, called only by the app"]],
  },
  SystemBootTime: {
    label: "System boot time",
    apis: "systemUptime, mach_absolute_time",
    reasons: [
      ["35F9.1", "Measure time between events in the app, or run timers"],
      ["8FFB.1", "Calculate absolute timestamps for events in the app"],
      ["3D61.1", "Include it in a bug report the user chooses to send"],
    ],
  },
  DiskSpace: {
    label: "Disk space",
    apis: "volumeAvailableCapacity…, statfs",
    reasons: [
      ["E174.1", "Check there's enough space before writing, or clean up when space is low"],
      ["85F4.1", "Show disk space to the user"],
      ["7D9E.1", "Include it in a bug report the user chooses to send"],
      ["B728.1", "Health research app: detect low space that affects data collection"],
    ],
  },
  ActiveKeyboards: {
    label: "Active keyboards",
    apis: "activeInputModes",
    reasons: [
      ["54BD.1", "Show a custom interface based on the active keyboards"],
      ["3EC4.1", "Your app is a custom keyboard and checks which keyboards are active"],
    ],
  },
};

// Names that are SDKs, not the app: everything the SDK pages know, plus common dependencies of those SDKs.
const EXTRA_SDKS = ["googleutilities", "googledatatransport", "googleappmeasurement", "nanopb", "fblpromises", "promises", "grpc", "abseil", "openssl", "appsflyerlib", "adjustsdk", "branch", "braze", "intercom", "stripe", "lottie", "snapkit", "rxswift", "realmswift"];

export function decoderData(kb) {
  const sdks = {};
  for (const s of kb) {
    for (const n of [s.identity, ...(s.aliases ?? []), ...s.products.map((p) => p.name)]) {
      const k = n.toLowerCase();
      if (k.length > 3 && !["vendor", "helpers", "webimage"].includes(k)) sdks[k] = { name: s.name, page: `/sdks/${s.identity}/` };
    }
  }
  for (const k of EXTRA_SDKS) sdks[k] ??= { name: null, page: null };
  return { reasons: REASONS, sdks };
}

export const DECODER_SECTION = `
<section class="block decoder" id="decode">
  <h2>Paste your email</h2>
  <p>Paste the email from App Store Connect, or just the ITMS lines. You'll get which file each warning is about, whether to fix it yourself or update an SDK, and the entry for your privacy manifest. It runs in your browser: nothing you paste leaves this page.</p>
  <label class="visually-hidden" for="itms-input">Email from App Store Connect</label>
  <textarea id="itms-input" rows="7" spellcheck="false" placeholder='ITMS-91053: Missing API declaration - Your app’s code in the "MyApp" file references one or more APIs that require reasons, including the following API categories: NSPrivacyAccessedAPICategoryUserDefaults.'></textarea>
  <div class="decoder-actions">
    <button type="button" id="itms-go">Decode email</button>
    <button type="button" id="itms-example" class="quiet">Try an example</button>
  </div>
  <p id="itms-error" class="decoder-error" role="alert" hidden></p>
  <div id="itms-out" aria-live="polite"></div>
</section>`;

export const DECODER_CSS = `
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
.decoder textarea { width: 100%; font: 500 0.88rem/1.5 ui-monospace, "SF Mono", Menlo, monospace; color: var(--ink); background: var(--slip); border: 1.5px solid var(--rule); border-radius: 10px; padding: 12px 14px; resize: vertical; }
.decoder textarea:focus { border-color: var(--kraft-deep); outline: none; }
.decoder-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 12px 0 0; }
.decoder button { font: 650 0.95rem var(--sans); padding: 11px 18px; border-radius: 9px; border: 0; background: var(--ink); color: var(--paper); cursor: pointer; }
.decoder button.quiet { background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1.5px var(--rule); }
.decoder button.copy { padding: 6px 12px; font-size: 0.85rem; background: transparent; color: var(--ink); box-shadow: inset 0 0 0 1.5px var(--rule); }
.decoder-error { color: var(--alarm); font: 500 0.95rem var(--sans); }
.finding { background: var(--slip); border: 1px solid var(--rule); border-radius: 12px; padding: 18px 20px; margin: 18px 0 0; }
.finding h3 { font: 650 1.05rem var(--sans); margin: 0 0 4px; display: flex; flex-wrap: wrap; gap: 8px; align-items: baseline; }
.finding .who { font: 500 0.85rem var(--sans); color: var(--muted); }
.finding .switch { font: 500 0.85rem var(--sans); color: var(--muted); margin: 6px 0 10px; }
.finding .switch label { margin-right: 14px; cursor: pointer; }
.finding p { margin: 8px 0; }
.finding .cat { margin: 12px 0 0; }
.finding .cat b { font: 600 0.95rem var(--sans); }
.finding select { display: block; width: 100%; margin: 6px 0 0; font: 500 0.92rem var(--sans); color: var(--ink); background: var(--paper); border: 1.5px solid var(--rule); border-radius: 8px; padding: 8px 10px; }
.snippet-head { display: flex; justify-content: space-between; align-items: center; margin: 22px 0 8px; font: 600 0.95rem var(--sans); }
`;

// Plain browser script; reads its data from a JSON block on the page.
export const DECODER_SCRIPT = `
(() => {
  const data = JSON.parse(document.getElementById("itms-data").textContent);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const EXAMPLE = 'ITMS-91053: Missing API declaration - Your app\\u2019s code in the "Pebble" file references one or more APIs that require reasons, including the following API categories: NSPrivacyAccessedAPICategoryUserDefaults.\\n\\nITMS-91053: Missing API declaration - Your app\\u2019s code in the "Pebble" file references one or more APIs that require reasons, including the following API categories: NSPrivacyAccessedAPICategoryFileTimestamp.\\n\\nITMS-91053: Missing API declaration - Your app\\u2019s code in the "FBLPromises" file references one or more APIs that require reasons, including the following API categories: NSPrivacyAccessedAPICategoryFileTimestamp.';
  let findings = [];

  function parse(text) {
    const out = new Map();
    const other = new Set();
    for (const chunk of text.split(/(?=ITMS-\\d{5})/)) {
      const code = (chunk.match(/^ITMS-(\\d{5})/) || [])[1];
      const cats = [...new Set([...chunk.matchAll(/NSPrivacyAccessedAPICategory(\\w+)/g)].map((m) => m[1]).filter((c) => data.reasons[c]))];
      let file = (chunk.match(/["\\u201C\\u201D]([^"\\u201C\\u201D\\n]{1,120})["\\u201C\\u201D]/) || [])[1];
      if (file) file = file.split("/").pop().replace(/\\.(framework|dylib|bundle)$/, "");
      if (code === "91061" && file) { add(out, file, "91061", []); continue; }
      if (code && code !== "91053" && !cats.length) { other.add(code); continue; }
      if (!cats.length) continue;
      add(out, file || "Your app", code || "91053", cats);
    }
    return { files: [...out.values()], other: [...other] };
  }
  function add(map, file, code, cats) {
    const f = map.get(file) || { file, codes: new Set(), cats: new Set() };
    f.codes.add(code); cats.forEach((c) => f.cats.add(c));
    const sdk = data.sdks[file.toLowerCase()];
    if (!map.has(file)) { f.sdk = sdk || null; f.isSdk = !!sdk || code === "91061"; }
    map.set(file, f);
  }

  function render() {
    const out = $("itms-out");
    let html = "";
    findings.forEach((f, i) => {
      const cats = [...f.cats];
      const sdkName = f.sdk && f.sdk.name ? f.sdk.name : f.file;
      html += '<div class="finding"><h3>' + esc(f.file) + ' <span class="who">' + (f.isSdk ? "SDK" : "your app") + "</span></h3>";
      html += '<div class="switch">This is: <label><input type="radio" name="who' + i + '" value="app"' + (f.isSdk ? "" : " checked") + '> my app</label><label><input type="radio" name="who' + i + '" value="sdk"' + (f.isSdk ? " checked" : "") + "> an SDK</label></div>";
      if (f.codes.has("91061")) {
        html += "<p><b>ITMS-91061, missing privacy manifest.</b> " + esc(sdkName) + " is on Apple's list of commonly used SDKs that must ship their own privacy manifest. Update it to a version that includes one; you can't fix this in your app's manifest.</p>";
      }
      if (cats.length && f.isSdk) {
        html += "<p>" + esc(sdkName) + " uses " + cats.map((c) => "<b>" + esc(data.reasons[c].label.toLowerCase()) + "</b>").join(" and ") + " APIs without declaring them in its own privacy manifest. Update it to a version that ships one with these categories. Adding them to your app's manifest doesn't count for the SDK's code.</p>";
        if (f.sdk && f.sdk.page) html += '<p><a href="' + f.sdk.page + '">What ' + esc(sdkName) + " declares</a></p>";
      } else if (cats.length) {
        html += "<p>Your code uses these APIs. Pick the reason that matches what it does; you may only use the API for the reasons you declare.</p>";
        cats.forEach((c) => {
          const r = data.reasons[c];
          const chosen = (f.choice && f.choice[c]) || r.reasons[0][0];
          html += '<div class="cat"><b>' + esc(r.label) + '</b> <span class="who">' + esc(r.apis) + '</span><select data-i="' + i + '" data-cat="' + c + '" aria-label="Reason for ' + esc(r.label) + '">' + r.reasons.map(([id, d]) => '<option value="' + id + '"' + (id === chosen ? " selected" : "") + ">" + id + ": " + esc(d) + "</option>").join("") + "</select></div>";
        });
      }
      html += "</div>";
    });
    out.innerHTML = html + '<div id="itms-snippet"></div>';
    renderSnippet();
  }

  function renderSnippet() {
    let html = "";
    const appCats = {};
    findings.filter((f) => !f.isSdk).forEach((f) => f.cats.forEach((c) => { appCats[c] = (f.choice && f.choice[c]) || data.reasons[c].reasons[0][0]; }));
    if (Object.keys(appCats).length) {
      const xml = "<key>NSPrivacyAccessedAPITypes</key>\\n<array>\\n" + Object.entries(appCats).map(([c, id]) => "  <dict>\\n    <key>NSPrivacyAccessedAPIType</key>\\n    <string>NSPrivacyAccessedAPICategory" + c + "</string>\\n    <key>NSPrivacyAccessedAPITypeReasons</key>\\n    <array><string>" + id + "</string></array>\\n  </dict>").join("\\n") + "\\n</array>";
      html += '<div class="snippet-head"><span>For your app\\u2019s PrivacyInfo.xcprivacy</span><button type="button" class="copy" id="itms-copy">Copy</button></div><pre><code id="itms-xml">' + esc(xml) + "</code></pre>";
      html += "<p>In Xcode, right-click the file › Open As › Source Code and paste this inside the top-level <code>&lt;dict&gt;</code>. If the key is already there, add the <code>&lt;dict&gt;</code> entries to its array instead. No privacy manifest yet? File › New › File, “App Privacy”, in the app target.</p>";
    }
    $("itms-snippet").innerHTML = html;
  }

  $("itms-go").addEventListener("click", () => {
    const text = $("itms-input").value.trim();
    const err = $("itms-error");
    err.hidden = true;
    if (!text) { err.textContent = "Paste the email first."; err.hidden = false; $("itms-out").innerHTML = ""; return; }
    const { files, other } = parse(text);
    findings = files;
    if (!files.length) {
      err.textContent = other.length ? "This decodes ITMS-91053 and ITMS-91061. ITMS-" + other.join(", ITMS-") + " is something else: the email's own text says what to fix." : "No ITMS-91053 or ITMS-91061 warnings found. Paste the lines that start with ITMS-.";
      err.hidden = false; $("itms-out").innerHTML = ""; return;
    }
    render();
    if (other.length) { err.textContent = "Also found ITMS-" + other.join(", ITMS-") + ", which this doesn't decode."; err.hidden = false; }
  });
  $("itms-example").addEventListener("click", () => { $("itms-input").value = EXAMPLE; $("itms-go").click(); });
  $("itms-input").addEventListener("input", () => { $("itms-error").hidden = true; });
  $("itms-out").addEventListener("change", (e) => {
    const t = e.target;
    if (t.matches("select[data-cat]")) { const f = findings[+t.dataset.i]; f.choice = Object.assign(f.choice || {}, { [t.dataset.cat]: t.value }); renderSnippet(); }
    if (t.matches("input[type=radio]")) { const i = +t.name.slice(3); findings[i].isSdk = t.value === "sdk"; render(); }
  });
  $("itms-out").addEventListener("click", async (e) => {
    if (e.target.id !== "itms-copy") return;
    try { await navigator.clipboard.writeText($("itms-xml").textContent); e.target.textContent = "Copied"; } catch { e.target.textContent = "Select and copy"; }
  });
})();
`;
