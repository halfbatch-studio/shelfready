// Hosted pages: `shelf publish --hosted` sends the facts the pages need, and the Worker in /hosted renders them with the same
// templates as `shelf pages`. Both sides use this module, so what the CLI refuses and what the server refuses never differ.
import { missingTraderFacts, needsImpressum, type Facts } from "./facts.js";
import type { Fetch } from "./listing.js";
import { CURRENT_VERSION } from "./migrate.js";
import { renderPages, type Page } from "./pages.js";
import type { CollectedDataType } from "./scan.js";

export const HOSTED_API = "https://api.shelfready.dev/v1/pages";
export const HOSTED_INVITE = "https://github.com/halfbatch-studio/shelfready/discussions/categories/ideas";
/** Request body limit in bytes. A long policy is about 10 KB. */
export const HOSTED_MAX_BYTES = 200_000;

/** What leaves the developer's machine: only what the public pages show. No bundle IDs, required-reason APIs or checklist. */
export function hostedPayload(facts: Facts) {
  const { app, publisher, data, privacyNotes, support, pages } = facts;
  return {
    version: facts.version,
    app: { name: app.name, tagline: app.tagline },
    publisher,
    data: { tracking: data.tracking, collected: data.collected, packages: data.packages },
    privacyNotes,
    support,
    pages: { impressumURL: pages.impressumURL, sitePrivacyURL: pages.sitePrivacyURL, credit: pages.credit, policyUpdated: pages.policyUpdated },
  };
}

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : {});

/**
 * Rebuild facts from untrusted JSON, field by field: unknown keys are dropped, types and lengths checked.
 * `problems` is empty when the pages can be published.
 */
export function readHosted(input: unknown): { facts: Facts; problems: string[] } {
  const problems: string[] = [];
  const root = obj(input);
  const app = obj(root.app), pub = obj(root.publisher), address = obj(pub.address), register = obj(pub.register);
  const data = obj(root.data), support = obj(root.support), pages = obj(root.pages);

  const text = (v: unknown, where: string, max: number, multiline = false): string => {
    if (v === undefined || v === null) return "";
    if (typeof v !== "string") {
      problems.push(`${where} must be text.`);
      return "";
    }
    if (v.length > max) problems.push(`${where} is longer than ${max} characters.`);
    // eslint-disable-next-line no-control-regex
    const clean = v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");
    return multiline ? clean : clean.replace(/\s+/g, " ").trim();
  };
  const url = (v: unknown, where: string): string => {
    const s = text(v, where, 500);
    if (s && !/^https:\/\/[^\s<>"'()]+$/.test(s)) problems.push(`${where} must be an https:// address.`);
    return s;
  };
  const flag = (v: unknown, where: string): boolean => {
    if (v !== undefined && v !== null && typeof v !== "boolean") problems.push(`${where} must be true or false.`);
    return v === true;
  };
  const items = (v: unknown, where: string, max: number): unknown[] => {
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) {
      problems.push(`${where} must be a list.`);
      return [];
    }
    if (v.length > max) problems.push(`${where} has more than ${max} entries.`);
    return v.slice(0, max);
  };
  const identifier = (v: unknown, where: string): string => {
    const s = text(v, where, 200);
    if (!/^[\w@./+:-]+$/.test(s)) problems.push(`${where} isn't a valid identifier.`);
    return s;
  };

  if (root.version !== CURRENT_VERSION) problems.push(`shelfready.yaml must be schema v${CURRENT_VERSION}: update shelf and run \`shelf migrate\`.`);

  const facts: Facts = {
    version: CURRENT_VERSION,
    app: { name: text(app.name, "app.name", 100), bundleIdentifiers: [], tagline: text(app.tagline, "app.tagline", 300) },
    publisher: {
      brand: text(pub.brand, "publisher.brand", 100),
      voice: pub.voice === "I" ? "I" : "we",
      name: text(pub.name, "publisher.name", 200),
      country: text(pub.country, "publisher.country", 2).toUpperCase(),
      email: text(pub.email, "publisher.email", 254),
      trader: flag(pub.trader, "publisher.trader"),
      address: {
        street: text(address.street, "publisher.address.street", 200),
        city: text(address.city, "publisher.address.city", 200),
        country: text(address.country, "publisher.address.country", 100),
      },
      phone: text(pub.phone, "publisher.phone", 50),
      contactURL: url(pub.contactURL, "publisher.contactURL"),
      vatId: text(pub.vatId, "publisher.vatId", 50),
      legalForm: text(pub.legalForm, "publisher.legalForm", 100),
      representative: text(pub.representative, "publisher.representative", 200),
      register: { court: text(register.court, "publisher.register.court", 200), number: text(register.number, "publisher.register.number", 100) },
    },
    data: {
      tracking: flag(data.tracking, "data.tracking"),
      collected: items(data.collected, "data.collected", 100).map((raw): CollectedDataType => {
        const c = obj(raw);
        return {
          type: identifier(c.type, "data.collected type"),
          linked: flag(c.linked, "data.collected linked"),
          tracking: flag(c.tracking, "data.collected tracking"),
          purposes: items(c.purposes, "data.collected purposes", 20).map((p) => identifier(p, "data.collected purpose")),
        };
      }),
      accessedAPIs: [],
      packages: items(data.packages, "data.packages", 500).map((p) => identifier(p, "data.packages entry")),
    },
    privacyNotes: items(root.privacyNotes, "privacyNotes", 50).map((n) => ({
      heading: text(obj(n).heading, "privacyNotes heading", 200),
      body: text(obj(n).body, "privacyNotes body", 10_000, true),
    })),
    support: {
      replyTime: text(support.replyTime, "support.replyTime", 100) || "within a few days",
      askFor: text(support.askFor, "support.askFor", 300),
      faq: items(support.faq, "support.faq", 100).map((f) => ({
        q: text(obj(f).q, "support.faq question", 300),
        a: text(obj(f).a, "support.faq answer", 5_000, true),
      })),
    },
    pages: {
      baseURL: "",
      impressumURL: url(pages.impressumURL, "pages.impressumURL"),
      sitePrivacyURL: url(pages.sitePrivacyURL, "pages.sitePrivacyURL"),
      credit: pages.credit !== false,
      policyUpdated: text(pages.policyUpdated, "pages.policyUpdated", 10),
    },
  };

  if (!facts.app.name) problems.push("app.name is empty.");
  if (!/^[A-Z]{2}$/.test(facts.publisher.country)) problems.push("publisher.country must be a two-letter code such as DE.");
  if (!/^[^\s@<>()[\]]+@[^\s@<>()[\]]+\.[^\s@<>()[\]]+$/.test(facts.publisher.email)) problems.push("publisher.email must be a public contact email.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(facts.pages.policyUpdated)) problems.push("pages.policyUpdated must be a date such as 2026-12-25.");
  problems.push(...missingTraderFacts(facts).map((m) => m.message));
  return { facts, problems };
}

export interface HostedPage extends Page {
  name: "privacy" | "support" | "impressum";
}

/** The pages as they'll be served from `baseURL`. Same templates as `shelf pages`. */
export function hostedPages(facts: Facts, baseURL: string): HostedPage[] {
  return renderPages({ ...facts, pages: { ...facts.pages, baseURL } }).map((p) => ({ ...p, name: p.path.replace(/\/$/, "") as HostedPage["name"] }));
}

/** An Impressum that lives elsewhere (pages.impressumURL), to link from the app's start page. */
export const externalImpressum = (facts: Facts): string => (needsImpressum(facts) && facts.pages.impressumURL) || "";

export interface PublishResult {
  url: string;
  version: number;
  /** false when the live pages already said exactly this. */
  changed: boolean;
  pages: { name: string; title: string; url: string }[];
  notes: string[];
}

export const NO_TOKEN = `Hosted pages are an invite-only beta. With an invite, set SHELFREADY_TOKEN and run this again. No invite yet? Ask at ${HOSTED_INVITE}`;

/** Publish the pages. Throws with a readable message when anything is missing or refused. */
export async function publishHosted(facts: Facts, opts: { fetch: Fetch; token?: string; endpoint?: string }): Promise<PublishResult> {
  const payload = hostedPayload(facts);
  const { problems } = readHosted(JSON.parse(JSON.stringify(payload)));
  if (problems.length) throw new Error(`Not published. Fix this in shelfready.yaml first:\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  if (!opts.token) throw new Error(NO_TOKEN);
  const endpoint = opts.endpoint ?? HOSTED_API;
  const { protocol, hostname } = new URL(endpoint);
  if (protocol !== "https:" && hostname !== "localhost" && !hostname.endsWith(".localhost")) throw new Error("The publish address must use https, so your token isn't sent in the clear.");
  let res: Response;
  try {
    res = await opts.fetch(endpoint, {
      method: "PUT",
      headers: { "content-type": "application/json", accept: "application/json", authorization: `Bearer ${opts.token}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error(`Couldn't reach ${hostname}. Your live pages haven't changed; try again in a minute.`);
  }
  const out = (await res.json().catch(() => ({}))) as Partial<PublishResult> & { error?: string; problems?: string[] };
  if (!res.ok) throw new Error([out.error ?? `${hostname} answered ${res.status}.`, ...(out.problems ?? []).map((p) => `  - ${p}`)].join("\n"));
  return out as PublishResult;
}
