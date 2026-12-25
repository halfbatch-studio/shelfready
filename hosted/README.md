# Hosted pages (invite-only beta)

`shelf publish --hosted` puts an app's privacy policy, support page and Impressum at `https://<app>.shelfready.dev/`. One Worker does everything: `api.shelfready.dev` takes the facts, renders them with the same templates as `shelf pages`, and every other subdomain serves the result from D1.

- **Sent by the CLI:** only what the public pages show (`hostedPayload` in `cli/src/core/hosted.ts`). No bundle IDs, code or checklist.
- **Stored:** the rendered pages, every version of them, and the SHA-256 of the app's token. No accounts, emails or visitor data; no cookies.
- **Refused:** missing trader details, a `shelfready.yaml` that no longer matches the app's SDKs, unsafe links. HTML in privacy notes and FAQ answers is shown as text.

## Set up once

1. From this folder on your own machine:
   ```sh
   (cd ../cli && npm ci && npm run build) && npm ci
   npx wrangler login
   npx wrangler d1 create shelfready-pages      # copy the database_id into wrangler.jsonc and commit it
   npx wrangler d1 migrations apply shelfready-pages --remote --env=""
   ```
2. Cloudflare dashboard › shelfready.dev › DNS: add `AAAA`, name `*`, address `100::`, **Proxied**. Existing records, such as the site's and email, keep working. If another subdomain already runs something through the Cloudflare proxy, give it its own Worker route set to "None" first, because this Worker answers every subdomain.
3. Workers & Pages › Create › import this repo:

   | Field | Value |
   |---|---|
   | Project name | `shelfready-pages` |
   | Root directory / Path | `/hosted` |
   | Build command | `cd ../cli && npm ci && npm run build && cd ../hosted && npm ci && npm run build` |
   | Deploy command | `npx wrangler deploy --env=""` |
   | Builds for other branches | off |

New files in `migrations/` need `npx wrangler d1 migrations apply shelfready-pages --remote --env=""` before the code that uses them is deployed.

## Manage apps

```sh
npm run app -- invite kipple     # prints the token once
npm run app -- list
npm run app -- rotate|suspend|resume|remove kipple
```

The developer sets the token as `SHELFREADY_TOKEN` (in CI, as a secret) and runs `shelf publish --hosted`. A removed address stays reserved, so nobody can take over a link that's still on the App Store.

## Try it locally

```sh
npm run dev
npm run app -- invite kipple --local
SHELFREADY_TOKEN=… SHELFREADY_API=http://localhost:8787/v1/pages node ../cli/dist/cli.js publish ../examples/kipple --hosted
open http://kipple.localhost:8787/
```

`npm test` runs the bundled Worker with a real local database and publishes with the real CLI.

## Before inviting other developers

The templates are drafts: have a lawyer review them. Hosting other people's pages also needs terms, a privacy notice for this service and a working abuse contact (the footer links to hello@shelfready.dev).
