# ShelfReady

[![npm](https://img.shields.io/npm/v/shelfready)](https://www.npmjs.com/package/shelfready)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)
[![ShelfReady MCP server – quality and maintenance score on Glama](https://glama.ai/mcp/servers/halfbatch-studio/shelfready/badges/score.svg)](https://glama.ai/mcp/servers/halfbatch-studio/shelfready)

Get an iOS app ready for the App Store shelf. ShelfReady reads your repo and keeps the non-code parts of a release honest: the privacy policy, support page and Impressum, your App Privacy answers, and a go-live checklist. In CI it fails the build when a new SDK or data type isn't covered by your policy.

It does not upload builds or fill in App Store Connect; use [`asc`](https://github.com/rudrankriyam/App-Store-Connect-CLI) or fastlane for that. ShelfReady covers the legal, privacy and web layer around them, with the EU steps most tools skip.

Try it in your app's repo, nothing to install:

```sh
npx -y shelfready check
```

Already on the App Store? Paste your link at **[shelfready.dev/check](https://shelfready.dev/check/)**.

Website, the full checklist and what common SDKs collect: **[shelfready.dev](https://shelfready.dev)**

## Quick start

```sh
brew install halfbatch-studio/tap/shelfready   # or: npm install -g shelfready   (Node 20+)

cd ~/path/to/your-app
shelf init --country DE --email support@example.com --brand "Your Studio" --voice I --base-url https://example.com/app/
# review shelfready.yaml: add privacy notes and FAQ
shelf pages --swiftui MyApp/LegalView.swift   # privacy, support, Impressum + in-app view
shelf store                                   # fastlane/app_privacy_details.json
shelf check --ci                              # fails on drift
shelf checklist --online                      # what's left before you submit
```

## Flutter apps

Run it from the Flutter project's root. ShelfReady reads `ios/` and `pubspec.lock`, and knows the Flutter packages of the SDKs it covers, such as `firebase_auth`, `sentry_flutter` and `purchases_flutter`. Other packages are listed for you to check. It covers the App Store only, not Google Play. `--swiftui` doesn't fit a Flutter app: show the Impressum in a widget called `LegalView`, or link to the page, and `shelf check` finds it.

## Commands

| Command | What it does |
|---|---|
| `shelf scan` | Reads bundle IDs, display names, permission texts (Info.plist and `INFOPLIST_KEY_*`), privacy manifests (XML or binary), export compliance, and packages from Package.resolved, Podfile.lock, Cartfile.resolved and, for Flutter apps, pubspec.lock |
| `shelf init` | Writes `shelfready.yaml` from the scan plus your publisher details; known SDKs add what they collect |
| `shelf pages` | Privacy policy, support page and Impressum (Germany and Austria) as Markdown with Jekyll front matter; `--swiftui` writes a `LegalView` for the in-app Impressum |
| `shelf store` | App Privacy answers in fastlane's `app_privacy_details.json` format; data types without an App Store Connect category are reported, never guessed |
| `shelf check` | Drift between `shelfready.yaml` and the repo, missing manifests, placeholder permission texts, unknown SDKs, trader details, in-app Impressum. `--ci` exits 1 on errors, `--online` checks the published pages, `--format github` annotates pull requests |
| `shelf checklist` | The go-live checklist: automatic items from `check`, manual ones you tick with `--done <id>`; `--markdown` writes it as a file |
| `shelf migrate` | Updates `shelfready.yaml` to the current schema, keeping your comments and style |
| `shelf listing` | Checks an app that's already live, from its App Store link alone: privacy policy and support page load, the policy has a contact and a date, EU trader details, an Impressum for German and Austrian traders, and whether the privacy label covers the SDKs the policy names. Also on the web at [shelfready.dev/check](https://shelfready.dev/check/) |
| `shelf feedback` | Answer two anonymous questions (what hosted ShelfReady would be worth, which store next) or get a prefilled GitHub link for an idea, a missing SDK or a wrong result. Sends nothing unless you answer |
| `shelf agents` | Adds a short note to `AGENTS.md` (or `CLAUDE.md` or `GEMINI.md`) so coding agents in the repo run the checks before a release; `shelf init` offers it |
| `shelf mcp` | Runs the MCP server on stdio, so Claude and other agents can use all of the above |

## Use with your coding agent

ShelfReady includes an MCP server (`shelf mcp`) and a skill, so the agent you build your app with can run the whole go-live flow: scan the repo, ask you for the publisher details it can't know, write the pages and App Privacy answers, and work through the checklist.

**Claude Code** (terminal, VS Code, JetBrains, desktop): install the plugin, which adds the skill and starts the server.

```sh
claude plugin marketplace add halfbatch-studio/shelfready
claude plugin install shelfready@shelfready
```

Then ask: "get this app ready for the App Store".

**Xcode 27** (Claude Agent, Codex or Gemini inside Xcode): use the **Add to Xcode** button at [shelfready.dev/#agents](https://shelfready.dev/#agents), or open Xcode › Settings › Intelligence › Plug-ins, choose Add Plug-in › Add from URL and enter:

```
https://github.com/halfbatch-studio/shelfready
```

The server runs through `npx`, so your Mac needs Node 20 or later.

**Gemini CLI:**

```sh
gemini extensions install https://github.com/halfbatch-studio/shelfready
```

**Antigravity:**

```sh
agy plugin install https://github.com/halfbatch-studio/shelfready
```

Both add the skill and the server.

**Codex CLI:**

```sh
codex mcp add shelfready -- npx -y shelfready mcp
```

**Cursor, Claude Desktop, Windsurf and other MCP clients:** add this to the client's MCP config (for Cursor, `.cursor/mcp.json` in your app repo).

```json
{
  "mcpServers": {
    "shelfready": { "command": "npx", "args": ["-y", "shelfready", "mcp"] }
  }
}
```

Tools: `scan`, `init`, `check`, `checklist`, `tick`, `pages`, `app_privacy`, `listing`, `sdk_info`, `migrate`, `feedback`. The repo tools take `path`, a local folder, and only ever write inside it; `listing` and `sdk_info` need no repo.

Prompts, shown as commands in clients that support them (in Claude Code: `/mcp__shelfready__ready`): `ready` walks through the whole go-live, `listing` checks a live App Store link, `itms` fixes an ITMS-91053 or ITMS-91061 email from Apple. The server is listed in the [MCP Registry](https://registry.modelcontextprotocol.io) as `io.github.halfbatch-studio/shelfready`.

The skill, [`plugin/skills/shelfready/SKILL.md`](plugin/skills/shelfready/SKILL.md), follows the open Agent Skills format: copy the folder into any agent that reads skills, or upload it to claude.ai. The npm package includes it too: in a project that has `shelfready` as a dev dependency, `npx skills sync` links it for your agents.

### Try it on Glama

ShelfReady is listed on [Glama](https://glama.ai/mcp/servers/halfbatch-studio/shelfready), where you can browse its tools and their quality scores, and try the server online in the [MCP Inspector](https://glama.ai/mcp/inspector) before installing it. Tools that need a repo can't do much there; `listing` and `sdk_info` work without one.

## GitHub Action

```yaml
# .github/workflows/shelfready.yml
name: ShelfReady
on: [push, pull_request]
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: halfbatch-studio/shelfready@v0
        with:
          online: "false"   # "true" also checks the live pages
```

Inputs: `path` (folder with `shelfready.yaml`, default `.`), `online` (default `false`), `fail-on-error` (default `true`). Findings appear as annotations and in the job summary.

## What ShelfReady knows about SDKs

`cli/knowledge/` describes 21 common SDKs (Firebase, RevenueCat, Sentry, Mixpanel, Amplitude, PostHog, Facebook, OneSignal, Bugsnag, Datadog, Segment, TelemetryDeck, Adapty, Superwall, Google Sign-In, Supabase, Alamofire, Kingfisher, SDWebImage, Lottie, Realm). Every entry is generated from the SDK's own privacy manifest and records the commit it came from; `npm run kb:import` refreshes them. Additions are welcome: add the SDK to `cli/knowledge/sources.yaml` and run the import.

## Config: `shelfready.yaml`

One file in your app repo holds the facts behind your pages: app, publisher (`voice: I` or `we`, trader status, Impressum details), collected data, privacy notes, FAQ, page URLs and checklist ticks. It's versioned: when ShelfReady changes the format, `shelf migrate` updates the file and lists what to review. The privacy policy and support page end with a small "Made with ShelfReady" line; set `pages.credit: false` to leave it out. The Impressum never has it. See [`examples/kipple`](examples/kipple) for a real one and its generated output.

## Status and limits

- Version 0.6. Used to ship [kipple](https://halfbatch.studio/kipple/); expect rough edges.
- **Not legal advice.** Page templates are drafts based on § 5 DDG, the GDPR and Apple's rules, not yet reviewed by a lawyer. You're responsible for what your pages say.
- iOS only for now.

## Repository

```
cli/        the `shelf` CLI and its core library (TypeScript), tests, SDK knowledge base
site/       shelfready.dev, generated from the same checklist items as the CLI
examples/   real configs and output
action.yml  the GitHub Action
plugin/     the Claude Code and Xcode plugin: skill and MCP server config
skills/     copy of the plugin's skill for Gemini CLI and Antigravity
```

## License

[Apache-2.0](LICENSE) © Half Batch. The license covers the code, not the names: "ShelfReady" and "Half Batch" aren't licensed for use by forks (see [NOTICE](NOTICE)).
