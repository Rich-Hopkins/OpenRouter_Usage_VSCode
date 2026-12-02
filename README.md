# OpenRouter Key Usage

See your OpenRouter API key spend and budget without leaving VS Code.

A small readout sits in the VS Code status bar showing the number you care about — remaining
budget, today's spend, percent of budget used, or the limit itself. Click it for the full picture.

## What it shows

The status bar item is deliberately terse. Click it to open a **popup** — a quick pick that floats
over the editor and closes on Escape or click-away, so it never takes over a tab. It shows:

- **Limit** and the reset interval (daily, weekly, monthly, or uncapped)
- **Spent this period** and **remaining**
- **Today / Week / Month** spend side by side
- **Lifetime** spend for this key
- **BYOK** usage, when the key has any
- **Free-model requests** used today, on free-tier keys
- A thin progress bar showing spend against the budget, with a tick marking how far through the
  period you are — so you can tell at a glance whether you are ahead of or behind the pace

The popup has **Refresh**, **Copy summary**, **Settings**, and **Dashboard** buttons in its title
bar. Copy summary puts a plain-text report on the clipboard, handy for a commit message or a chat.

Prefer a bigger surface? Set `openrouterUsage.presentation` to `panel` for a full webview panel
in its own editor tab, with the same information laid out as a two-column table.

## Choosing what the status bar shows

All settings live under **Settings ▸ OpenRouter Key Usage** (or run
**OpenRouter Key Usage: Open Settings**):

| Setting | What it does |
| --- | --- |
| Show in status bar | Turn the readout off entirely without uninstalling |
| Metric | Today, week, month, remaining, limit, percent of budget, or spent / remaining |
| Show spent / limit | Override the metric with a single `$spent / $limit` figure |
| Decimal places | 2 to 4, for people who care about fractions of a cent |
| Warn above | Percentage of budget at which the readout turns amber (50–99) |
| Show free-model counter | Hide the free-tier request count if you do not use it |
| Refresh interval | 5 to 60 minutes |
| Pause when inactive | Stop polling while the VS Code window is in the background |
| Presentation | `popup` (floats over the editor) or `panel` (own editor tab) |

## Where the API key comes from

The extension looks for the key in two places, in this order:

1. **The key you saved with `OpenRouter Key Usage: Set API Key`.** It is stored in VS Code's
   `SecretStorage`, which is backed by the operating system keychain — DPAPI on Windows, Keychain
   on macOS, libsecret on Linux. Other accounts on the machine cannot read it, and it is never
   written in plain text.
2. **The `OPENROUTER_API_KEY` environment variable**, if you prefer to keep the key out of the
   extension's own storage. You can turn this fallback off in Settings.

The key is only ever sent to `https://openrouter.ai/api/v1/key`, over HTTPS, as a bearer token.

## Privacy

The extension makes exactly one kind of network request: `GET https://openrouter.ai/api/v1/key`,
authenticated with your key. It sends no telemetry, no analytics, and no usage data anywhere else.
Nothing is written to disk except the key in the OS keychain, and only if you choose to save one.

## Commands

| Command | What it does |
| --- | --- |
| `OpenRouter Key Usage: Show Usage Panel` | Open the detail panel |
| `OpenRouter Key Usage: Refresh` | Fetch now |
| `OpenRouter Key Usage: Copy Summary` | Copy the plain-text report |
| `OpenRouter Key Usage: Set API Key` | Save a key to the OS keychain |
| `OpenRouter Key Usage: Clear Stored API Key` | Delete the saved key |
| `OpenRouter Key Usage: Open Settings` | Jump to the settings page |
| `OpenRouter Key Usage: Open OpenRouter Dashboard` | Open the OpenRouter credits page |

## Requirements

- VS Code 1.90 or later
- An OpenRouter account and an API key

## Troubleshooting

The extension writes diagnostics to an **OpenRouter Key Usage** output channel (**View ▸ Output**,
then pick the channel from the dropdown). If the readout says "key rejected", the key was refused
by OpenRouter — check it with **Set API Key**. If it says "no data", the first fetch has not
succeeded yet; click the readout to retry.

## Building from source

```
npm install
npm run compile
npm test
```

Build a VSIX you can install or publish:

```
npm run package
```

The VSIX lands in the project root as `OpenRouter_Usage_VSCode-<version>.vsix`.

To publish a release, bump the version and run the release script:

```
npm version patch
npm run release:dry-run   # build and report, changes nothing
npm run release           # build, tag, push, and publish the GitHub release
```

`npm run release` requires a clean tree on `master` and an authenticated `gh` CLI.

The source is split into `src/models` (the wire DTOs and the immutable snapshot), `src/services`
(all the logic — no `vscode` import, fully unit tested), and `src/ui` plus `src/extension.ts` (the
VS Code host: the status bar item, the webview panel, and the commands).

[SPEC.md](SPEC.md) is the contract the code is built against — the status bar states, the refresh
policy, the key resolution order, the theming rules, and the build, versioning, and licensing
decisions. Every behavioural rule in it is covered by a test.

## License

GNU General Public License v3.0 only (`GPL-3.0-only`). You may use, modify, and share this
extension freely. If you distribute it or a modified version, you must keep it under the same
license and make the source available. See [LICENSE](LICENSE) for the full terms. Third-party
components are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
