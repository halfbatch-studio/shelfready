# shelfready.dev

A single static page: the App Store go-live checklist, generated from the same items as `shelf checklist` (`cli/src/core/checklist.ts`), plus a short intro to the CLI. Self-hosted fonts, no cookies or tracking; visitors' ticks stay in their own browser (localStorage).

## Build
```sh
cd ../cli && npm ci && npm run build
cd ../site && npm ci && npm run build     # writes dist/
```

## Deploy (Cloudflare Workers Builds)
The site is a static-assets-only Worker; `wrangler.jsonc` says what to upload (`dist/`) and attaches `shelfready.dev` as a custom domain.

Settings › Builds:

| Field | Value |
|---|---|
| Root directory | `/site` |
| Build command | `cd ../cli && npm ci && npm run build && cd ../site && npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` |
| Build variable | `NODE_VERSION` = `22` (optional) |

The Worker's name in the dashboard must match `"name"` in `wrangler.jsonc` (`shelfready`). Every push to `main` redeploys, so the checklist on the site always matches the CLI.

Check locally without deploying: `npx wrangler deploy --dry-run`.

## What people do on the site

- **Listing checks:** every fresh check adds anonymous counts to Analytics Engine (dataset `shelfready_stats`): the worst result, trader status, and which rules passed or failed. Never the app ID, never the visitor.
- **Hosted waitlist:** `/api/waitlist` stores email, price answer and optional note in the KV namespace bound as `WAITLIST` (created by Wrangler on first deploy), only with the consent box ticked. It also counts the price answer anonymously.
- **Read both:** `CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… ./scripts/stats.sh 30` (token with "Account Analytics: Read"; the waitlist part uses `wrangler login`). The KV entries are also browsable in the dashboard under Storage & Databases › KV.
- **Feedback:** the check page and SDK pages link to GitHub Discussions (Ideas) and the issue templates in `.github/ISSUE_TEMPLATE`.

When the hosted version launches (or is dropped), email the waitlist once, then delete the namespace's keys: that's what people consented to.
