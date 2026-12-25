# Changelog

## Unreleased

- `shelf publish --hosted` (invite-only beta): publishes the privacy policy, support page and Impressum to `<app>.shelfready.dev`. Only what the pages show is sent. It stops when shelfready.yaml doesn't match the app's SDKs, or trader details are missing; `--dry-run` prints the pages without sending anything. Needs `SHELFREADY_TOKEN`.
- Removed the `shelf login` placeholder, which never did anything.

## 0.7.0 (2026-12-24)

- Xcode 27: install ShelfReady as a plug-in from its repo URL, or with the "Add to Xcode" button on shelfready.dev. It's the same skill and MCP server as the Claude Code plugin.
- The npm package now includes the agent skill, so `npx skills sync` can link it from `node_modules`.
- Gemini CLI extension and Antigravity plugin: the same skill and MCP server, installed from the repo URL.
- `shelf agents` and `shelf init` add their note to `GEMINI.md` when that's the only agent file in the repo.
- Flutter: `scan`, `init` and `check` read `pubspec.lock` (or `pubspec.yaml` without one, with a warning), so Firebase, Sentry, RevenueCat and other known SDKs are found even when `ios/Podfile.lock` isn't in the repo. A Dart `LegalView` widget or a link to the Impressum counts as the in-app Impressum.
- Fixed: the privacy policy listed a service several times when it came from several packages, such as Firebase's pods.

## 0.6.0 (2026-12-13)

- The privacy policy and support page end with a small "Made with ShelfReady" line linking to shelfready.dev. Set `pages.credit: false` in shelfready.yaml to leave it out; the Impressum never has it. `shelf pages` and the MCP `pages` tool say so when they write the pages.

## 0.5.0 (2026-12-13)

- MCP prompts: `ready` (get this app ready for the App Store), `listing` (check a live listing) and `itms` (fix an ITMS-91053/91061 email). Claude Code shows them as `/mcp__shelfready__ready` and so on.
- MCP server info and the registry entry now include the ShelfReady icon and website, for clients and directories that show them.
- Tested on Node 20, 22 and 24; releases build on Node 24.

## 0.4.1 (2026-12-13)

- MCP: clearer tool descriptions. Each now says what it returns, when it fails, and when to use it instead of a related tool (scan vs check, check vs checklist, init vs migrate…), so agents pick the right one. The `path` parameter says it's a local folder, not a URL.

## 0.4.0 (2026-12-07)

- `shelf feedback` and the MCP tool `feedback`: answer two anonymous questions (what hosted ShelfReady would be worth per app per month, which store next) or get prefilled GitHub links for an idea, a missing SDK or a wrong result. Nothing is sent unless you answer, and only the chosen options go out. The skill tells agents to offer it only when something is missing or wrong.
- shelfready.dev: the same poll on the home page (no email), links to GitHub Discussions and new issue templates from check results and SDK pages, and anonymous counts of which listing checks pass and fail.

## 0.3.0 (2026-11-21)

- `shelf listing <App Store link>` and the MCP tool `listing`: check a live app without its repo. Reads the listing (privacy label, links, EU trader details), then checks that the privacy policy and support page load, the policy names a contact and a date, trader details are complete, German and Austrian traders link an Impressum, and the label covers the SDKs the policy names (from the knowledge base). It also warns when an app charges money but isn't declared as a trader.
- shelfready.dev/check: the same check in the browser, from a form on the home page. Served by a small Worker (`/api/check`) that stores nothing and caches results for an hour.

## 0.2.1 (2026-11-21)

- `shelf checklist`: live-page items show as "not checked" (`?`) instead of open when you run without `--online`, and the summary says how many weren't checked.
- Listed in the official MCP Registry as `io.github.halfbatch-studio/shelfready`; the release workflow publishes each version there.
- README: setup for Claude Code (from the terminal, so it also works in VS Code), Codex CLI and other MCP clients.
- `shelf agents`, and an offer in `shelf init` (`--agents-note`, `--no-agents-note`; `agentsNote` in the MCP tool): adds a short ShelfReady note to `AGENTS.md`, or `CLAUDE.md` if the repo uses that, so every coding agent in the repo runs the checks before a release.
- shelfready.dev: a page per SDK (what it collects and what to declare in App Privacy), a section for coding agents, `llms.txt`, `sitemap.xml`.

## 0.2.0 (2026-11-20)

- `shelf mcp`: an MCP server on stdio with the CLI's commands as tools (`scan`, `init`, `check`, `checklist`, `tick`, `pages`, `app_privacy`, `sdk_info`, `migrate`). No new dependencies; tested against the official MCP SDK client. Tools only write inside the app repo.
- Claude Code plugin in `plugin/`: a ShelfReady skill plus the MCP server. Install with `/plugin install shelfready --marketplace halfbatch-studio/shelfready`.

## 0.1.1 (2026-11-19)

- Fix: the npm package now includes the built CLI (`dist/`). 0.1.0 on npm was missing it, so `shelf` didn't run.
- Publishing always builds first, and CI checks the package contents before every release.

## 0.1.0 (2026-11-19)

First public version, used to ship [kipple](https://halfbatch.studio/kipple/).

- `shelf scan`, `init`, `pages` (privacy policy, support page, Impressum, SwiftUI `LegalView`), `store --privacy-json`, `check` (`--ci`, `--online`, `--format github`), `checklist`, `migrate`
- Config schema v2 with migrations
- SDK knowledge base: 21 SDKs, generated from their own privacy manifests
- GitHub Action
