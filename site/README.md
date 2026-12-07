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
- **Poll:** `/api/poll` takes two optional answers (what hosted ShelfReady is worth per app per month, which store next) from the home page, `shelf feedback` or the MCP tool `feedback`, and counts only the chosen options and where they came from (web, cli, mcp). No email, no free text.
- **Read the numbers:** `CLOUDFLARE_ACCOUNT_ID=… CLOUDFLARE_API_TOKEN=… ./scripts/stats.sh 30` (token with "Account Analytics: Read").
- **Feedback:** the check page and SDK pages link to GitHub Discussions (Ideas) and the issue templates in `.github/ISSUE_TEMPLATE`.

People who want to hear about the hosted version watch the repo's releases on GitHub; the site keeps no addresses.
