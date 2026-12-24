// ShelfReady MCP server: the CLI's commands as MCP tools over stdio (`shelf mcp`).
// Hand-rolled JSON-RPC instead of @modelcontextprotocol/sdk to keep the package dependency-free;
// test/mcp.test.ts checks it against the official SDK client.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import {
  addAgentsNote, type AgentsNoteResult, appPrivacy, check, checkListing, feedbackLinks, POLL_OPTIONS, POLL_QUESTIONS, sendPoll, checklist, checklistSummary, checkOnline, CURRENT_VERSION, factsToYAML, initFacts, knowledgeBase, legalView,
  lookup, migrateFile, pageFiles, CREDIT_NOTE, readFacts, scan, sdkCollects, sdkTracks, setTicks, type Finding,
} from "./index.js";

const VERSION = (createRequire(import.meta.url)("../package.json") as { version: string }).version;
const PROTOCOL_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const INSTRUCTIONS = `ShelfReady gets an iOS app ready for the App Store: privacy policy, support page, Impressum (DE/AT), App Privacy answers and a go-live checklist, all generated from one file, shelfready.yaml, in the app's repo.
Every tool takes \`path\`, the app repository (default: the server's working directory).
Typical flow: scan → init (if there's no shelfready.yaml) → fill privacyNotes and support.faq in the YAML with the developer → check → pages → app_privacy → checklist (tick manual items only when the developer confirms they did them).
Never invent publisher facts (legal name, address, VAT ID, register): ask the developer. Generated pages are drafts, not legal advice.`;

type Json = Record<string, unknown>;
interface Tool {
  name: string;
  title: string;
  description: string;
  inputSchema: Json;
  annotations: Json;
  run: (args: Json) => Promise<{ text: string; data: Json }> | { text: string; data: Json };
}

class ToolError extends Error {}

const pathProp = { path: { type: "string", description: "Absolute path to the app's repository on this machine (a local folder, not a URL). Default: the server's working directory." } };
const str = (description: string) => ({ type: "string", description });
const bool = (description: string) => ({ type: "boolean", description });

function repo(args: Json): string {
  return resolve(typeof args.path === "string" && args.path ? args.path : process.cwd());
}

/** Resolve a file the tool will write, refusing anything outside the repo. */
function inside(root: string, file: string): string {
  const full = resolve(root, file);
  const rel = relative(root, full);
  if (rel.startsWith("..") || isAbsolute(rel)) throw new ToolError(`${file} is outside the repository ${root}; refusing to write there.`);
  return full;
}

function load(root: string) {
  const file = join(root, "shelfready.yaml");
  if (!existsSync(file)) throw new ToolError(`No shelfready.yaml in ${root}. Run the init tool first.`);
  try {
    return { file, ...readFacts(file) };
  } catch (e) {
    throw new ToolError(e instanceof Error ? e.message : String(e));
  }
}

/** "NSPrivacyCollectedDataTypePurchaseHistory" → "PurchaseHistory". */
const short = (s: string) => s.replace(/^NSPrivacyCollectedDataType(Purpose)?/, "");

const icon = (level: Finding["level"]) => (level === "error" ? "✗" : level === "warn" ? "!" : "✓");
const findingLines = (findings: Finding[]) => findings.map((f) => `${icon(f.level)} ${f.rule}: ${f.message}`).join("\n");
const counts = (findings: Finding[]) => ({
  errors: findings.filter((f) => f.level === "error").length,
  warnings: findings.filter((f) => f.level === "warn").length,
});

async function findingsFor(root: string, online: boolean) {
  const { facts, fileVersion } = load(root);
  const s = scan(root);
  let findings = check(facts, s, { fileVersion });
  let onlineFindings: Finding[] | undefined;
  if (online) {
    onlineFindings = await checkOnline(facts);
    findings = [...findings.filter((f) => f.level !== "ok"), ...onlineFindings];
    if (!findings.some((f) => f.level !== "ok")) findings.unshift({ level: "ok", rule: "all", message: "shelfready.yaml matches the repo." });
  }
  return { facts, fileVersion, scan: s, findings, onlineFindings };
}

export const TOOLS: Tool[] = [
  {
    name: "scan",
    title: "Scan an iOS repo",
    description: "Inventory a local iOS repository without changing anything: Xcode projects, bundle IDs, display names, permission texts (NS…UsageDescription), privacy manifests (PrivacyInfo.xcprivacy) and third-party packages (SwiftPM, CocoaPods, Carthage, and pub packages in Flutter apps). Use it first, to see what an app contains; it needs no shelfready.yaml. Returns a short summary plus the full inventory as data (projects, bundleIdentifiers, displayNames, purposeStrings, packages, privacyManifests). An empty list means nothing of that kind was found; it fails only if path isn't a folder. To compare the repo with shelfready.yaml use check; for App Store Connect answers use app_privacy.",
    inputSchema: { type: "object", properties: { ...pathProp } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (a) => {
      const r = scan(repo(a));
      const text = [
        `Bundle IDs: ${r.bundleIdentifiers.join(", ") || "none"}`,
        `Display names: ${r.displayNames.join(", ") || "none"}`,
        `Permission texts: ${Object.keys(r.purposeStrings).sort().join(", ") || "none"}`,
        ...(r.flutter ? [`Flutter app: ${r.flutter.pubspec}${r.flutter.locked ? "" : " (no pubspec.lock, so indirect SDKs may be missing: run flutter pub get)"}`] : []),
        `Packages: ${r.packages.map((p) => p.identity).join(", ") || "none"}`,
        `Privacy manifests: ${r.privacyManifests.length}`,
      ].join("\n");
      return { text, data: r as unknown as Json };
    },
  },
  {
    name: "init",
    title: "Create shelfready.yaml",
    description: "Create shelfready.yaml, the single source of truth for the pages, from a scan of the repo plus the publisher facts you pass. Use it once per app, when there's no shelfready.yaml yet (after scan). Ask the developer for country, email, brand, legal name and trader status first; never guess them. Returns the YAML written and notes on what the developer still needs to fill in (privacy notes, FAQ). Fails if shelfready.yaml already exists unless force is true, which overwrites the developer's edits. To update an existing file's schema use migrate; to record progress use tick.",
    inputSchema: {
      type: "object",
      properties: {
        ...pathProp,
        country: str("Publisher country, ISO 3166-1 alpha-2 (e.g. DE). Decides which pages are required."),
        email: str("Public contact email shown on the pages."),
        brand: str("Brand or studio name shown on the pages."),
        publisher: str("Legal name. Required for traders."),
        trader: bool("EU trader status: true if the app or in-app purchases cost money."),
        phone: str("Second contact channel for DE/AT traders."),
        voice: { type: "string", enum: ["I", "we"], description: "How pages speak: I (solo developer) or we (team)." },
        baseUrl: str("Where the pages will live, e.g. https://example.com/myapp/"),
        force: bool("Overwrite an existing shelfready.yaml."),
        agentsNote: bool("Also add a short ShelfReady note to AGENTS.md (or CLAUDE.md or GEMINI.md, if the repo uses that) so coding agents run the checks before a release. Ask the developer first."),
      },
      required: ["country", "email"],
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    run: (a) => {
      const root = repo(a);
      const out = join(root, "shelfready.yaml");
      if (existsSync(out) && a.force !== true) throw new ToolError(`${out} exists. Pass force: true to overwrite it (the developer's edits would be lost).`);
      let result;
      try {
        result = initFacts(scan(root), a as unknown as Parameters<typeof initFacts>[1]);
      } catch (e) {
        throw new ToolError(e instanceof Error ? e.message : String(e));
      }
      const yaml = factsToYAML(result.facts);
      writeFileSync(out, yaml);
      const lines = [`Wrote ${out}`, ...result.notes];
      let agents: AgentsNoteResult | undefined;
      if (a.agentsNote === true) {
        agents = addAgentsNote(root);
        lines.push(agents.action === "present" ? `${relative(root, agents.file)} already has the ShelfReady note.` : `${agents.action === "created" ? "Created" : "Added the ShelfReady note to"} ${relative(root, agents.file)}.`);
      }
      return { text: lines.join("\n"), data: { file: out, notes: result.notes, yaml, ...(agents ? { agentsNote: agents } : {}) } };
    },
  },
  {
    name: "check",
    title: "Preflight check",
    description: "Find what's wrong before a release: compares shelfready.yaml with the repo and reports new SDKs or data types the pages don't mention, missing privacy manifests or reasons, placeholder permission texts, missing trader or Impressum details, and an outdated schema. online: true also fetches the live pages and checks they show the YAML's date, email and FAQ. Returns each finding as error, warning or ok with a message, plus counts. Read-only; fails if there's no shelfready.yaml (run init). Use it after code changes and before pages; for the whole release to-do list, including manual steps, use checklist.",
    inputSchema: { type: "object", properties: { ...pathProp, online: bool("Also check the live pages over the network.") } },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: async (a) => {
      const { findings } = await findingsFor(repo(a), a.online === true);
      const c = counts(findings);
      return { text: `${findingLines(findings)}\n\n${c.errors} errors, ${c.warnings} warnings.`, data: { ...c, findings } };
    },
  },
  {
    name: "checklist",
    title: "Go-live checklist",
    description: "The full go-live to-do list: automatic items computed from the same rules as check, plus manual items (trademark search, App Store Connect forms, TestFlight…) that the developer ticks with tick. Returns every item with its status (done, todo, fail, or unchecked when it needs online: true), the ID of manual items, and how to do each open one. Read-only; fails if there's no shelfready.yaml. Use it to show the developer what's left; for just the problems in the repo use check.",
    inputSchema: { type: "object", properties: { ...pathProp, online: bool("Also verify the live pages over the network.") } },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: async (a) => {
      const r = await findingsFor(repo(a), a.online === true);
      const rows = checklist({ facts: r.facts, scan: r.scan, findings: check(r.facts, r.scan, { fileVersion: r.fileVersion }), ...(r.onlineFindings ? { online: r.onlineFindings } : {}) });
      const mark = { done: "✓", todo: "○", fail: "✗", unchecked: "?" } as const;
      const lines = rows.map((x) => `${mark[x.status]} ${x.title}${x.detail ? ` (${x.detail})` : ""}${x.automatic ? "" : ` [${x.id}]`}${x.status !== "done" && x.how ? `\n    ${x.how}` : ""}`);
      const done = rows.filter((x) => x.status === "done").length;
      const unchecked = rows.filter((x) => x.status === "unchecked").length;
      return { text: `${lines.join("\n")}\n\n${checklistSummary(rows).replace("--online", "online: true")}`, data: { done, unchecked, total: rows.length, items: rows } };
    },
  },
  {
    name: "tick",
    title: "Tick checklist items",
    description: "Record that the developer finished manual checklist items (or undo it with done: false), in shelfready.yaml, keeping its comments. Take item IDs from checklist. Only tick an item when the developer says they did it; never on your own judgement. Returns the file and IDs changed. Fails on unknown IDs or automatic items, which can't be ticked: fix what check reports instead. Safe to repeat.",
    inputSchema: {
      type: "object",
      properties: { ...pathProp, ids: { type: "array", items: { type: "string" }, description: "Manual item IDs, e.g. [\"trademark\", \"testflight\"]." }, done: bool("false to untick. Default true.") },
      required: ["ids"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (a) => {
      const { file } = load(repo(a));
      const ids = Array.isArray(a.ids) ? a.ids.map(String) : [];
      if (!ids.length) throw new ToolError("Pass at least one checklist item ID in ids.");
      const done = a.done !== false;
      try {
        writeFileSync(file, setTicks(file, ids, done));
      } catch (e) {
        throw new ToolError(e instanceof Error ? e.message : String(e));
      }
      return { text: `${done ? "Ticked" : "Unticked"} ${ids.join(", ")} in ${file}.`, data: { file, ids, done } };
    },
  },
  {
    name: "pages",
    title: "Generate legal pages",
    description: "Generate the privacy policy, support page and (for DE/AT) Impressum as Markdown from shelfready.yaml, into out (default shelfready/pages), overwriting earlier versions. swiftui also writes a SwiftUI LegalView with the Impressum for the in-app requirement. write: false returns the pages without writing anything, for review. Returns the files written and notes, such as a missing pages.baseURL. Fails if there's no shelfready.yaml or a path is outside the repo. Run check first so the pages don't miss an SDK. The pages are drafts, not legal advice.",
    inputSchema: {
      type: "object",
      properties: {
        ...pathProp,
        out: str("Output folder inside the repo. Default shelfready/pages."),
        frontMatter: { type: "string", enum: ["jekyll", "none"], description: "Front matter for static site generators. Default jekyll." },
        swiftui: str("Also write LegalView.swift to this path inside the repo."),
        write: bool("false to only return the pages. Default true."),
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: (a) => {
      const root = repo(a);
      const { facts } = load(root);
      const files = pageFiles(facts, a.frontMatter === "none" ? "none" : "jekyll");
      if (a.write === false) {
        return { text: files.map((f) => `=== ${f.file} ===\n${f.content}`).join("\n\n"), data: { written: [], pages: files } };
      }
      const dir = inside(root, typeof a.out === "string" && a.out ? a.out : "shelfready/pages");
      mkdirSync(dir, { recursive: true });
      const written = files.map((f) => {
        writeFileSync(join(dir, f.file), f.content);
        return join(dir, f.file);
      });
      const notes: string[] = [];
      if (facts.pages.credit !== false) notes.push(CREDIT_NOTE);
      if (typeof a.swiftui === "string" && a.swiftui) {
        const swift = inside(root, a.swiftui);
        mkdirSync(dirname(swift), { recursive: true });
        writeFileSync(swift, legalView(facts));
        written.push(swift);
        if (!facts.pages.baseURL) notes.push("pages.baseURL is empty; the LegalView links will be relative and won't open.");
      }
      return { text: [`Wrote:`, ...written.map((w) => `  ${relative(root, w)}`), ...notes].join("\n"), data: { written, notes } };
    },
  },
  {
    name: "app_privacy",
    title: "App Privacy answers",
    description: "Derive the App Store Connect App Privacy answers (the privacy label) from shelfready.yaml, in fastlane's app_privacy_details.json format. Returns the JSON, whether the answer is simply \"Data Not Collected\", and the data types that couldn't be mapped: those must be answered by hand in App Store Connect, never guessed. Writes nothing unless write gives a path inside the repo, which it overwrites. Fails if there's no shelfready.yaml. Use it after check passes; for what a single SDK collects use sdk_info.",
    inputSchema: { type: "object", properties: { ...pathProp, write: str("Save the JSON to this path inside the repo, e.g. fastlane/app_privacy_details.json.") } },
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false },
    run: (a) => {
      const root = repo(a);
      const { facts } = load(root);
      const { entries, unmapped } = appPrivacy(facts);
      const json = JSON.stringify(entries, null, 2) + "\n";
      const notCollected = entries.every((e) => (e as { data_protections?: string[] }).data_protections?.includes("DATA_NOT_COLLECTED"));
      const lines = [notCollected ? "No data collected: answer \"Data Not Collected\" in App Store Connect." : `${entries.length} data types to declare in App Store Connect.`];
      let file: string | undefined;
      if (typeof a.write === "string" && a.write) {
        file = inside(root, a.write);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, json);
        lines.push(`Wrote ${relative(root, file)}. Upload with: fastlane run upload_app_privacy_details_to_app_store json_path:${relative(root, file)}`);
      }
      if (unmapped.length) lines.push(`Answer by hand in App Store Connect: ${unmapped.join(", ")}`);
      return { text: `${lines.join("\n")}\n\n${json}`, data: { entries, unmapped, ...(file ? { file } : {}) } };
    },
  },
  {
    name: "sdk_info",
    title: "What an SDK collects",
    description: "Look up what a third-party iOS SDK collects, from ShelfReady's knowledge base built from each SDK's own privacy manifest: data types, whether they're linked to the user or used for tracking, purposes, and the repository and commit it was read from. Without name, lists the SDKs covered. An unknown SDK returns found: false with what to do instead, not an error. Needs no repo or network. Use it to answer questions about one SDK; to check a whole app use check.",
    inputSchema: { type: "object", properties: { name: str("Swift package identity, CocoaPods or Carthage name, e.g. sentry-cocoa, firebase-ios-sdk, Alamofire.") } },
    annotations: { readOnlyHint: true, openWorldHint: false },
    run: (a) => {
      if (typeof a.name !== "string" || !a.name) {
        const sdks = knowledgeBase().map((e) => ({ identity: e.identity, name: e.name, vendor: e.vendor }));
        return { text: sdks.map((s) => `${s.identity}: ${s.name} (${s.vendor})`).join("\n"), data: { sdks } };
      }
      const e = lookup(a.name);
      if (!e) return { text: `${a.name} isn't in the knowledge base yet. Read its PrivacyInfo.xcprivacy, or the vendor's privacy docs, and add what it collects to shelfready.yaml by hand.`, data: { found: false } };
      const collects = sdkCollects(e);
      const text = [
        `${e.name} (${e.vendor}), checked ${e.checked} at ${e.repository} ${e.commit.slice(0, 7)}`,
        `Tracking: ${sdkTracks(e) ? "yes" : "no"}`,
        `Collects:${collects.length ? "" : " nothing declared"}`,
        ...collects.map((c) => `  - ${short(c.type)}${c.linked ? ", linked to the user" : ""}${c.tracking ? ", used for tracking" : ""}${c.purposes?.length ? `, for ${c.purposes.map(short).join(", ")}` : ""}`),
        ...(e.notes ? [`Notes: ${e.notes}`] : []),
      ].join("\n");
      return { text, data: { found: true, entry: e as unknown as Json, collects, tracking: sdkTracks(e) } };
    },
  },
  {
    name: "listing",
    title: "Check a live App Store listing",
    description: "Check an app that is already live on the App Store, without its repo: the privacy policy and support page load, the policy has a contact and a date, EU trader details are complete, German and Austrian traders link an Impressum, and the App Privacy label covers the SDKs the policy names. Takes an App Store link or numeric app ID. Returns the app's title and seller, each finding (ok, info, warning or error) with how to fix it, and how many checks pass. Read-only; fetches public pages. Fails if the app isn't found or the App Store can't be reached. Use it for published apps, or apps whose code you don't have; for a repo use check.",
    inputSchema: { type: "object", properties: { app: str("App Store link (apps.apple.com/…/id123456789) or numeric app ID.") }, required: ["app"] },
    annotations: { readOnlyHint: true, openWorldHint: true },
    run: async (a) => {
      let report;
      try {
        report = await checkListing(String(a.app ?? ""), { fetch, kb: knowledgeBase() });
      } catch (e) {
        throw new ToolError(e instanceof Error ? e.message : String(e));
      }
      const mark = { ok: "✓", warn: "!", error: "✗", info: "i" } as const;
      const lines = report.findings.map((f) => `${mark[f.level]} ${f.title}${f.detail ? ` (${f.detail})` : ""}${f.level !== "ok" && f.fix ? `\n    ${f.fix}` : ""}`);
      return { text: `${report.app.title} by ${report.app.seller}\n${lines.join("\n")}\n\n${report.passed} of ${report.total} checks pass.`, data: report as unknown as Json };
    },
  },
  {
    name: "feedback",
    title: "Send feedback to ShelfReady",
    description: "Only when the developer asks to give feedback or says something is missing. Sends their anonymous answers to two questions (price: what hosted ShelfReady would be worth per app per month; next: which store to support next), and/or returns prefilled GitHub links for an idea, a missing SDK or a wrong result that the developer opens and posts themselves. Never answer the questions on the developer's behalf. Only the chosen options are sent. Answers and links can be combined in one call: the result confirms what was counted and lists each link for the developer to open; nothing is posted for them. With no arguments, returns the two questions and their options to ask the developer. Fails only if shelfready.dev can't be reached when sending answers.",
    inputSchema: {
      type: "object",
      properties: {
        price: { type: "string", enum: Object.keys(POLL_OPTIONS.price), description: Object.entries(POLL_OPTIONS.price).map(([k, v]) => `${k}: ${v}`).join("; ") },
        next: { type: "string", enum: Object.keys(POLL_OPTIONS.next), description: Object.entries(POLL_OPTIONS.next).map(([k, v]) => `${k}: ${v}`).join("; ") },
        idea: str("An idea in the developer's words; returns a prefilled link to post it on GitHub Discussions."),
        sdk: str("An SDK the knowledge base doesn't know; returns a prefilled link to request it."),
        wrong: str("What ShelfReady got wrong; returns a prefilled link to report it."),
      },
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    run: async (a) => {
      const lines: string[] = [];
      const data: Json = {};
      const price = typeof a.price === "string" ? a.price : undefined;
      const next = typeof a.next === "string" ? a.next : undefined;
      if (price || next) {
        try {
          await sendPoll({ ...(price ? { price } : {}), ...(next ? { next } : {}) }, { fetch, source: "mcp" });
        } catch (e) {
          throw new ToolError(e instanceof Error ? e.message : String(e));
        }
        lines.push("Counted. Only the chosen answers were sent: no email, nothing about the developer or the app.");
        data.sent = { ...(price ? { price } : {}), ...(next ? { next } : {}) };
      }
      if (typeof a.idea === "string" && a.idea) lines.push(`Idea, for the developer to open and post: ${(data.ideaURL = feedbackLinks.idea(a.idea))}`);
      if (typeof a.sdk === "string" && a.sdk) lines.push(`SDK request, for the developer to open and post: ${(data.sdkURL = feedbackLinks.sdk(a.sdk))}`);
      if (typeof a.wrong === "string" && a.wrong) lines.push(`Wrong-result report, for the developer to open and post: ${(data.wrongURL = feedbackLinks.wrongResult(a.wrong))}`);
      if (!lines.length) {
        lines.push(`Ask the developer, if they want to answer: ${POLL_QUESTIONS.price} (${Object.values(POLL_OPTIONS.price).join(", ")}) and ${POLL_QUESTIONS.next} (${Object.values(POLL_OPTIONS.next).join(", ")}). Ideas and votes: ${feedbackLinks.ideas}`);
        data.questions = POLL_QUESTIONS;
        data.options = POLL_OPTIONS as unknown as Json;
      }
      return { text: lines.join("\n"), data };
    },
  },
  {
    name: "migrate",
    title: "Migrate shelfready.yaml",
    description: `Upgrade an older shelfready.yaml to the current schema (v${CURRENT_VERSION}), keeping the developer's comments and wording. Use it when check reports an outdated schema, or after updating ShelfReady; to create a file use init. Returns the versions before and after and a note per change; dryRun: true shows them without writing. Already current: says so and changes nothing. Fails if there's no shelfready.yaml or it can't be parsed. Safe to repeat.`,
    inputSchema: { type: "object", properties: { ...pathProp, dryRun: bool("Show what would change without writing.") } },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    run: (a) => {
      const file = join(repo(a), "shelfready.yaml");
      if (!existsSync(file)) throw new ToolError(`No shelfready.yaml in ${repo(a)}.`);
      let r;
      try {
        r = migrateFile(file);
      } catch (e) {
        throw new ToolError(e instanceof Error ? e.message : String(e));
      }
      if (r.from === r.to) return { text: `shelfready.yaml is already schema v${r.to}.`, data: { from: r.from, to: r.to, notes: [], written: false } };
      const write = a.dryRun !== true;
      if (write) writeFileSync(file, r.text);
      return { text: [`v${r.from} → v${r.to}`, ...r.notes, write ? `Wrote ${file}.` : "(dry run, nothing written)"].join("\n"), data: { from: r.from, to: r.to, notes: r.notes, written: write } };
    },
  },
];

const ICONS = [
  { src: "https://shelfready.dev/apple-touch-icon.png", mimeType: "image/png", sizes: ["180x180"] },
  { src: "https://shelfready.dev/favicon.svg", mimeType: "image/svg+xml", sizes: ["any"] },
];

// Prompts: ready-made requests that clients show as commands (in Claude Code: /mcp__shelfready__ready).
interface Prompt {
  name: string;
  title: string;
  description: string;
  arguments: { name: string; description: string; required: boolean }[];
  text: (args: Record<string, string>) => string;
}

export const PROMPTS: Prompt[] = [
  {
    name: "ready",
    title: "Get this app ready for the App Store",
    description: "Walk through everything between code done and live on the App Store for the app in this repo: scan, shelfready.yaml, pages, App Privacy answers and the go-live checklist.",
    arguments: [{ name: "path", description: "App repository folder, if not the current one.", required: false }],
    text: (a) => `Get the iOS app${a.path ? ` in ${a.path}` : " in this repo"} ready for the App Store with the ShelfReady tools. Start with scan and tell me what you found. If there's no shelfready.yaml, ask me for the details only I know (country, public email, brand, legal name, trader status) before running init; never guess them. Then run check and fix what it finds with me, generate the pages and the App Privacy answers, and finish with the checklist. Only tick manual items I confirm I've done.`,
  },
  {
    name: "listing",
    title: "Check a live App Store listing",
    description: "Check an app that's already on the App Store: privacy and support links, EU trader details, Impressum and the privacy label.",
    arguments: [{ name: "app", description: "App Store link or numeric app ID.", required: true }],
    text: (a) => `Check this App Store listing with the ShelfReady listing tool: ${a.app}. Summarise what passes, then explain each problem and how to fix it, most important first.`,
  },
  {
    name: "itms",
    title: "Fix an ITMS email from Apple",
    description: "Explain an ITMS-91053 (missing API declaration) or ITMS-91061 (missing SDK privacy manifest) email and fix it in this repo.",
    arguments: [{ name: "email", description: "The email text from App Store Connect.", required: true }],
    text: (a) => `Apple sent this after my last upload:\n\n${a.email}\n\nFor each file it names, work out whether it's my app or an SDK (use scan to see my packages). For my app, add the missing NSPrivacyAccessedAPITypes entries to the right PrivacyInfo.xcprivacy with the reason that matches what my code does, and ask me when it's unclear. For an SDK, tell me which version to update to; don't paper over it in my app's manifest. Then run check.`,
  },
];

interface Request {
  jsonrpc: "2.0";
  id?: string | number | null;
  method?: string;
  params?: Json;
}

/** Handle one JSON-RPC message. Returns the response, or undefined for notifications. */
export async function handle(msg: Request): Promise<Json | undefined> {
  const isRequest = msg.id !== undefined && msg.id !== null;
  const reply = (result: Json) => ({ jsonrpc: "2.0", id: msg.id, result });
  const fail = (code: number, message: string) => ({ jsonrpc: "2.0", id: msg.id ?? null, error: { code, message } });
  if (msg?.jsonrpc !== "2.0" || typeof msg.method !== "string") return isRequest ? fail(-32600, "Invalid request") : undefined;
  if (!isRequest) return undefined; // notifications/initialized, notifications/cancelled, …

  switch (msg.method) {
    case "initialize": {
      const asked = String(msg.params?.protocolVersion ?? "");
      return reply({
        protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSIONS[0],
        capabilities: { tools: { listChanged: false }, prompts: { listChanged: false } },
        serverInfo: { name: "shelfready", title: "ShelfReady", version: VERSION, websiteUrl: "https://shelfready.dev", icons: ICONS },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply({});
    case "tools/list":
      return reply({ tools: TOOLS.map(({ run: _run, ...t }) => t) });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === msg.params?.name);
      if (!tool) return fail(-32602, `Unknown tool: ${String(msg.params?.name)}`);
      const args = (msg.params?.arguments ?? {}) as Json;
      try {
        const { text, data } = await tool.run(args);
        return reply({ content: [{ type: "text", text }], structuredContent: data });
      } catch (e) {
        const message = e instanceof ToolError || e instanceof Error ? e.message : String(e);
        return reply({ content: [{ type: "text", text: message }], isError: true });
      }
    }
    case "prompts/list":
      return reply({ prompts: PROMPTS.map(({ text: _text, ...p }) => p) });
    case "prompts/get": {
      const prompt = PROMPTS.find((p) => p.name === msg.params?.name);
      if (!prompt) return fail(-32602, `Unknown prompt: ${String(msg.params?.name)}`);
      const args = (msg.params?.arguments ?? {}) as Record<string, string>;
      const missing = prompt.arguments.filter((a) => a.required && !args[a.name]).map((a) => a.name);
      if (missing.length) return fail(-32602, `Missing argument: ${missing.join(", ")}`);
      return reply({ description: prompt.description, messages: [{ role: "user", content: { type: "text", text: prompt.text(args) } }] });
    }
    default:
      return fail(-32601, `Method not found: ${msg.method}`);
  }
}

/** Serve MCP over stdio: one JSON-RPC message per line. Only protocol messages go to stdout. */
export async function serveStdio(input: NodeJS.ReadableStream = process.stdin, output: NodeJS.WritableStream = process.stdout): Promise<void> {
  // Anything a dependency logs must not corrupt the protocol stream.
  console.log = console.info = (...args: unknown[]) => console.error(...args);
  const send = (m: unknown) => output.write(JSON.stringify(m) + "\n");
  const rl = createInterface({ input, crlfDelay: Infinity });
  const pending = new Set<Promise<void>>();
  for await (const line of rl) {
    if (!line.trim()) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
      continue;
    }
    const p = (async () => {
      if (Array.isArray(parsed)) {
        const out = (await Promise.all(parsed.map((m) => handle(m as Request)))).filter(Boolean);
        if (out.length) send(out);
      } else {
        const out = await handle(parsed as Request);
        if (out) send(out);
      }
    })();
    pending.add(p);
    void p.finally(() => pending.delete(p));
  }
  await Promise.all(pending);
}
