// Feedback from the toolkit: the same two anonymous poll questions as shelfready.dev, plus prefilled GitHub links
// for ideas, wrong results and missing SDKs. Nothing is ever sent unless someone asks for it, and only the chosen options go out.
// Uses only fetch, so the Cloudflare Worker validates answers against these same options.

export const REPO = "https://github.com/halfbatch-studio/shelfready";
export const POLL_ENDPOINT = "https://shelfready.dev/api/poll";

export const POLL_OPTIONS = {
  price: { "free-only": "Only if free", eur3: "€3", eur5: "€5", eur10: "€10 or more", company: "My company would pay" },
  next: { "google-play": "Google Play", "mac-app-store": "Mac App Store", web: "Web apps", "cross-platform": "Flutter / React Native", chrome: "Chrome Web Store", nothing: "iOS is enough" },
} as const;

export const POLL_QUESTIONS = {
  price: "What would hosted ShelfReady (your pages hosted and checked daily) be worth to you, per app, per month?",
  next: "Which store should ShelfReady support next?",
} as const;

import type { Fetch } from "./listing.js";

export type PollAnswers = { price?: string; next?: string };

/** Throws with a readable message when an answer isn't one of the options. */
export function validatePoll(a: PollAnswers): void {
  if (!a.price && !a.next) throw new Error("Give at least one answer: --price or --next.");
  for (const key of ["price", "next"] as const) {
    const v = a[key];
    if (v && !(v in POLL_OPTIONS[key])) throw new Error(`--${key} must be one of: ${Object.keys(POLL_OPTIONS[key]).join(", ")}`);
  }
}

/** Send poll answers. Only the chosen options and the source (cli or mcp) are sent. */
export async function sendPoll(a: PollAnswers, opts: { fetch: Fetch; source: "cli" | "mcp"; endpoint?: string }): Promise<void> {
  validatePoll(a);
  const body = JSON.stringify({ ...(a.price ? { price: a.price } : {}), ...(a.next ? { next: a.next } : {}), source: opts.source });
  let res: Response;
  try {
    res = await opts.fetch(opts.endpoint ?? POLL_ENDPOINT, { method: "POST", headers: { "content-type": "application/json", accept: "application/json" }, body, signal: AbortSignal.timeout(8000) });
  } catch {
    throw new Error("Couldn't reach shelfready.dev. Answer on the website instead: https://shelfready.dev/#hosted");
  }
  if (!res.ok) {
    const out = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(out.error ?? `shelfready.dev answered ${res.status}.`);
  }
}

/** Prefilled GitHub links. Opening one and posting it is up to the person: nothing is posted for them. */
export const feedbackLinks = {
  ideas: `${REPO}/discussions/categories/ideas`,
  idea: (title: string, body = "") =>
    `${REPO}/discussions/new?${new URLSearchParams({ category: "ideas", title: title.slice(0, 120), ...(body ? { body: body.slice(0, 1500) } : {}) })}`,
  wrongResult: (what = "") => `${REPO}/issues/new?${new URLSearchParams({ template: "wrong-result.yml", ...(what ? { title: `Wrong result: ${what.slice(0, 100)}` } : {}) })}`,
  sdk: (name = "") => `${REPO}/issues/new?${new URLSearchParams({ template: "sdk-request.yml", ...(name ? { title: `SDK: ${name.slice(0, 100)}` } : {}) })}`,
  releases: `${REPO}/releases`,
};
