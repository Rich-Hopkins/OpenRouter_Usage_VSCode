# OpenRouter Key Usage — behaviour specification

This document is the contract the extension is built against. It describes *what* the extension
does, not how it is coded.

Sections 1–13 are behaviour, and every rule in them is covered by a test in `test/`; the test names
are the executable form of this spec. Sections 14–17 record how the extension is built, versioned,
and licensed — decisions that are easy to lose and expensive to get wrong at publish time.

---

## 1. Scope

The extension shows the spend and budget of a single OpenRouter API key in the VS Code status bar,
and a detail popup on click. It does not manage keys, does not proxy requests, and does not track
anything across machines.

### 1.1 Platform

VS Code only. The extension is a Node.js extension bundled with esbuild, targeting VS Code 1.90 and
later. It uses the `StatusBarItem` API for the readout, a webview for the panel, `SecretStorage`
for the key, and the `configuration` contribution for settings.

This is a sibling of the Visual Studio extension, not a port of it. The two share no shell APIs —
no `IVsStatusbar`, no theme resource keys, no `DialogPage`. What they share is the *behaviour*:
the same status bar states, the same refresh policy, the same key resolution order, and the same
formatting rules, so the two readouts agree to the cent.

### 1.2 Out of scope, deliberately

**Session cost.** OpenRouter's key endpoint does not return a per-session cost, and deriving one
from balance deltas is unreliable when the same key is used elsewhere (another IDE, a CLI, a
hosted agent). The extension therefore never displays a session-cost figure. This was considered
and rejected; it is not an oversight.

---

## 2. Data source

One endpoint, one request shape:

```
GET https://openrouter.ai/api/v1/key
Authorization: Bearer <key>
Accept: application/json
```

- Timeout: 15 seconds.
- The response is mapped to an immutable `KeyUsageSnapshot` stamped with the fetch time.
- Budget fields are read from `data.effective_budget` when present, falling back to the legacy
  top-level `limit` / `limit_remaining` / `limit_reset` fields.
- `spent this period` is `effective_budget.spend_usd`, falling back to `usage_weekly`.
- `remaining` is `effective_budget.remaining_usd`, falling back to `limit - spent`, falling back to
  `limit_remaining`.
- Timestamps are parsed as ISO 8601 and displayed in UTC as `yyyy-MM-dd HH:mm`.

### Response classification

| Condition | Status | Effect |
| --- | --- | --- |
| 2xx with a `data` object | `Success` | Snapshot replaces the current one |
| 2xx with no `data` object | `Failed` | "response contained no data" |
| 2xx with malformed JSON | `Failed` | "invalid response: …" |
| 401 or 403 | `KeyRejected` | Polling pauses for 5 minutes |
| 429 | `RateLimited` | Deferral per §5.3 |
| Any other non-2xx | `Failed` | "HTTP \<code\> \<reason\>" |
| Timeout / cancellation | `Failed` | "request timed out" |
| Any other exception | `Failed` | The exception message, or its type name if blank |
| Blank key | `NotConfigured` | No request is made |

A `Failed` or `RateLimited` result never discards the last good snapshot. It is marked **stale**
instead, keeping its values and gaining a reason string.

---

## 3. Key resolution

Resolved fresh on every refresh, in this order:

1. **Stored key** — VS Code `SecretStorage`, which is backed by the OS keychain (DPAPI on Windows,
   Keychain on macOS, libsecret on Linux). Unreadable by other accounts; never written in plain
   text.
2. **`OPENROUTER_API_KEY` environment variable** — only when the "use environment variable" setting
   is on.
3. **None** — the readout shows "not configured".

Rules:

- A stored key always wins over the environment variable.
- Whitespace-only values count as absent at every step.
- A read failure from the store is treated as "no stored key" and falls through to the environment
  variable. It never throws.
- Resolved keys are trimmed.
- For display, a key is masked: the first 8 and last 4 characters with an ellipsis between, or just
  the last 4 with a leading ellipsis when the key is 8 characters or shorter. An empty key displays
  as `****`. Environment-sourced keys are prefixed `env: `.

---

## 4. Status bar text

The readout is prefixed `OR Usage ` in every state. The prefix is part of the text, not decoration.

### 4.1 State-driven text

| State | Text | Accent |
| --- | --- | --- |
| Not configured | `OR Usage — not configured` | Inherit |
| Key rejected | `OR Usage key rejected` | Error |
| Normal, no snapshot yet | `OR Usage — no data` | Inherit |
| Normal, with snapshot | Per §4.2 | Inherit, or Warning when the budget warning is active |

### 4.2 Metric text

With a snapshot present and "show spent / limit" off:

| Metric | Text |
| --- | --- |
| Today | `OR Usage Today $<n>` |
| Week | `OR Usage Week $<n>` |
| Month | `OR Usage Month $<n>` |
| Remaining | `OR Usage Remaining $<n>`, or `OR Usage Remaining none (uncapped)` |
| Limit | `OR Usage Limit $<n> <interval>`, or `OR Usage Limit none (uncapped)` |
| Percent of budget | `OR Usage <p>% of $<limit>`, or `OR Usage no limit` |
| Spent / remaining | `OR Usage $<spent> / $<remaining>`, or `OR Usage $<spent> / none (uncapped)` |

With "show spent / limit" on and a positive limit, the metric is overridden by
`OR Usage $<spent> / $<limit>`. An uncapped key ignores the override and falls back to the metric.

### 4.3 Staleness

A stale snapshot keeps its text but the prefix becomes `OR Usage ~`. A stale snapshot never shows
the warning accent, because the value it would warn about is no longer current.

### 4.4 Number formatting

- Money uses a fixed minimum of two decimals and up to the configured maximum (2–4). The format is
  `0.00` followed by `#` placeholders, so `1.5` renders as `1.50` at every setting and `1.2345`
  renders as `1.2345` only at 4.
- Rounding is half away from zero, applied to the decimal string rather than the binary value, so
  `1.005` renders as `1.01` at two decimals.
- Percentages use one decimal place.
- The compact limit in the percent metric uses up to two decimals with no trailing zeros.
- All formatting is culture-invariant, so the readout does not change shape with the OS locale.

### 4.5 Tooltip

`Spent $<spent> of $<limit> <interval> · resets <timestamp> · <stale reason>`, omitting the parts
that do not apply. An uncapped key reads `Spent $<spent> · uncapped`. The tooltip also carries
Settings, Refresh, and Dashboard links.

### 4.6 Progress bar

Shown only when the key has a positive limit.

- Fill fraction is `spent / limit`, clamped to 0–1.
- The elapsed tick is the fraction of the budget period that has passed, clamped to 0–1, and is
  omitted when the reset time or the period length is unknown.
- Period length is 1 day for `daily`, 7 for `weekly`, 30 for `monthly`, and unknown otherwise.
- The tick is kept fully inside the track: its offset is clamped to `[0, width - tickWidth]`.
- Fill and tick widths round half away from zero, so a 1-pixel tick never disappears.

---

## 5. Refresh policy

### 5.1 Intervals

| Constant | Value |
| --- | --- |
| Minimum interval | 300 s (5 min) |
| Maximum interval | 3600 s (60 min) |
| Rejected pause | 5 min |
| Minimum backoff | 60 s |
| Timer tick | 15 s |

The configured interval is clamped to 300–3600 s. A refresh never happens more often than the
minimum interval, whatever the setting.

### 5.2 When a refresh may run

A refresh runs when all of these hold:

- the extension is not disposed and no refresh is already in flight;
- the gate allows it (below);
- for a non-manual refresh, the settings say to poll: the readout is enabled, and either the
  window is focused or "pause when inactive" is off.

The gate:

- A server-imposed rate-limit deferral blocks **everything**, including manual refreshes.
- A post-rejection pause blocks only automatic refreshes.
- A manual refresh bypasses the interval floor.
- Recording an attempt clears both the deferral and the rejection pause.

### 5.3 Backoff after a rate limit

- With a `Retry-After` header: wait exactly that long. A negative value means zero.
- Without one: wait half the poll interval, but never less than 60 s.

### 5.4 Startup refresh

On activation, a refresh is issued immediately when the readout is enabled and the gate allows it.
This exists so the user does not sit looking at "no data" for a full interval. It is not a manual
refresh, so it does not bypass the interval floor.

### 5.5 Triggers

| Trigger | Manual | Spinner |
| --- | --- | --- |
| Extension activation (startup) | No | No |
| Timer tick, every 15 s | No | No |
| Window regains focus | No | No |
| Clicking the status bar item | Yes | No |
| Clicking Refresh in the panel | Yes | Yes |
| Changing a setting | Yes | No |

Clicking the status bar item refreshes without a spinner, because opening the panel is itself the
visible response. The spinner is reserved for the Refresh button, where nothing else would show
that the click registered.

---

## 6. Budget warning

- The warning is active when `percent of budget >= warn percent`. The threshold is clamped to
  50–99.
- The warning turns the status bar text amber and the progress bar amber.
- The warning fires **once per crossing**: the first time the budget is seen at or above the
  threshold, and again only after it has dropped back below.
- A stale snapshot never shows the warning accent.
- The error accent is `#E05252`; the warning accent is `#E8A33D`.

---

## 7. Theming

The extension must be legible in every VS Code theme, including custom ones.

- The status bar item uses the theme's own status bar colours. The warning and error accents map to
  VS Code's built-in `statusBarItem.warningForeground` / `statusBarItem.errorForeground` and their
  background counterparts, so they follow the active theme rather than fighting it.
- The panel is a webview and takes every colour from the `--vscode-*` CSS variables the host
  injects — `--vscode-foreground`, `--vscode-button-background`, `--vscode-progressBar-background`,
  `--vscode-panel-border`, and so on. No colour is hard-coded except the two semantic accents.
- The panel's content is served under a strict Content-Security-Policy: `default-src 'none'`, with
  a per-load nonce on the single `<style>` and single `<script>`. There are no inline event
  handlers and no remote resources.
- **Accent selection:** the first candidate colour that reaches a contrast ratio of at least 3.0
  against the background wins. If none does, the first parseable candidate is adjusted — lightened
  or darkened in 5% steps — until it does, falling back to whichever of pure white or pure black
  contrasts better.
- Contrast uses the WCAG 2.x relative-luminance formula, with the 3.0 threshold for non-text
  graphics.

---

## 8. Presentation and layout

Clicking the status bar item opens a **popup** by default: a quick pick that floats over the
editor, closes on Escape or click-away, and never occupies an editor tab.

- The popup is a single column of label/description rows, one per figure.
- The budget bar is 20 block characters, filled in proportion to spend, with the elapsed fraction
  in the row description.
- The key label appears in the popup title.
- The four actions are Refresh, Copy summary, Settings, and Dashboard, as title-bar buttons, so
  they are reachable without scrolling.
- When no key is configured, the popup offers a single "Open settings" row.

Setting `openrouterUsage.presentation` to `panel` switches to a webview panel in its own editor
tab instead. The panel reflows with the editor column, uses a `minmax(140px, max-content)` label
column so labels never clip, draws its progress bar with percentage widths, and is reused if
already open.

---
## 9. Click feedback

Every click that does something must look like it did something, even when the work finishes
instantly.

- **Refresh** shows a spinner for a minimum of 700 ms, then hides it. The spinner is a rotating arc
  in the button's own foreground colour, so it is visible in every theme.
- **Copy summary** replaces the button label with "Copied" for 1.6 s.
- Both are driven by a single rule: the feedback stays up for `max(0, minimum - elapsed)`. A
  feedback duration of zero or less is a no-op, and a clock that has gone backwards is treated as
  "no time has passed".

---

## 10. Copy summary format

Plain text, one row per line, label padded to 22 characters:

```
OpenRouter key usage
Key                   <label or (unknown)>
Resets                <timestamp>          (when known)
Expires               <timestamp>          (when known)
Limit                 $<n> / <interval>   (or "none (uncapped)")
Spent this period     $<n>
Remaining             $<n>                (when known)
Today                 $<n>
Week                  $<n>
Month                 $<n>
Lifetime (this key)   $<n>
BYOK usage            $<n>                (only when non-zero)
Free-model requests   <used> / <limit> today   (free tier or any use)
Budget                <p>% used ($<spent> of $<limit>)   (only at or above the warn threshold)
Status                stale — <reason>    (only when stale)
```

Trailing blank lines are trimmed.

---

## 11. Settings

One settings page, contributed under `openrouterUsage.*`.

| Setting | Default | Range | Notes |
| --- | --- | --- | --- |
| `showInStatusBar` | on | — | Off removes the item and stops background polling |
| `metric` | `remaining` | enum | Ignored while `showSpentOfLimit` is on |
| `showSpentOfLimit` | off | — | Overrides the metric |
| `decimalPlaces` | 4 | 2–4 | Clamped |
| `warnPercent` | 80 | 50–99 | Clamped |
| `showFreeModelCounter` | on | — | Hides the free-tier row |
| `refreshIntervalSeconds` | 300 | 300–3600 | Clamped |
| `pauseWhenInactive` | on | — | Stops polling while the window is in the background |
| `useEnvironmentVariable` | on | — | Fallback only |
| `presentation` | `popup` | `popup` / `panel` | Popup floats over the editor; panel takes a tab |

The API key is not a setting: it is written with **Set API Key** into `SecretStorage` and cleared
with **Clear Stored API Key**. Changing any setting re-reads the settings, re-injects or removes the
status bar item, re-renders, and forces a refresh.

---

## 12. Diagnostics

A dedicated **OpenRouter Key Usage** output channel records:

- each fetch that changed the snapshot, with the resulting status bar text;
- key save and clear;
- every caught exception, with its stack trace.

Logging must never throw, and must be safe to call from any thread.

---

## 13. Failure behaviour

The extension must never take VS Code down with it.

- Every entry point that touches the host is wrapped so that an exception is logged, not thrown.
- A failure to read settings falls back to defaults.
- A failure to read the key store falls back to the environment variable.
- A failed fetch leaves the last good snapshot on screen, marked stale.
- Disposal is idempotent and never throws.

---

## 14. Repository and build

### 14.1 Layout

| Path | Purpose |
| --- | --- |
| `src/models` | Wire DTOs, the metric enum, and the immutable snapshot. No `vscode` import. |
| `src/services` | All logic. No `vscode` import. Fully unit tested. |
| `src/ui` | The popup, the webview panel, and the shared view-model. |
| `src/extension.ts` | The VS Code host: status bar item, timer, commands, activation. |
| `test` | Vitest tests over `src/models` and `src/services`. |

The `vscode` module is only imported by `src/ui` and `src/extension.ts`. Everything else is plain
TypeScript, which is what makes it testable without a running editor.

### 14.2 Commands

```
npm install
npm run compile      # bundle with esbuild
npm run check-types  # tsc --noEmit
npm test             # vitest run
npm run package      # production bundle + vsce package
npm run release      # build, tag, and publish a GitHub release
```

`npm run package` writes `OpenRouter_Usage_VSCode-<version>.vsix` to the project root, taking the
version from `package.json`.

A clean build is zero type errors and zero test failures.

---

## 15. Versioning

### 15.1 Where the version lives

The single source of truth is the `version` field in `package.json`. Nothing else needs editing to
ship an update.

### 15.2 Why it matters

VS Code will not install a VSIX over an existing installation unless the new version is higher.
Bumping the version is what lets an already-installed copy update in place, with no uninstall and
reinstall.

### 15.3 Current version

`1.0.3`. Version 1.0.0 was tagged but never released; 1.0.1 was built locally. Once a build is
installed anywhere, treat the version as consumed and increment from there.

### 15.4 Cutting a release

```
npm version patch          # bump package.json and package-lock.json
npm run release:dry-run    # build the VSIX and report what would happen
npm run release            # build, tag v<version>, push, publish the GitHub release
```

`npm run release` refuses to run unless the tree is clean, `HEAD` is on `master`, and neither the
tag nor the GitHub release already exists. It attaches `OpenRouter_Usage_VSCode-<version>.vsix` to
the release. Requires the `gh` CLI, authenticated.

---

## 16. Licensing

### 16.1 The extension

GPL-3.0-only. The full text is in `LICENSE`, unmodified — the GPL permits verbatim copying of the
license document but not alteration of it.

Every source file carries a two-line header:

```ts
// Copyright (C) 2026 Rich Hopkins
// SPDX-License-Identifier: GPL-3.0-only
```

GPL-3.0's own "How to Apply These Terms" section directs attaching a notice to each source file,
and that is what makes the copyleft terms travel with the code. The SPDX identifier is used rather
than the fifteen-line boilerplate block because it is machine-readable and is the current FSF
recommendation.

### 16.2 Why GPL-3.0 and not something else

The original intent was: free to use and modify, attribution required, derivatives may not be sold.
Three of those four are ordinary open-source terms. The fourth — no selling — is incompatible with
the Open Source Definition, which forbids restricting sale (clause 1) and forbids discriminating
against fields of endeavour (clause 6). No wording can satisfy it and remain open source.

GPL-3.0 was chosen as the closest OSI-approved license: it preserves attribution and share-alike,
and it prevents anyone taking the code proprietary. It does permit selling, provided the source
ships under the same license. That is the accepted trade.

### 16.3 Third-party components

`THIRD-PARTY-NOTICES.md` must ship with any distribution. All runtime dependencies are permissive
(MIT), so none of them constrain the extension's own license. The build- and test-only dependencies
(esbuild, TypeScript, Vitest, `@vscode/vsce`) are not redistributed.

---

## 17. Test coverage map

169 tests, all passing.

| Area | Test file |
| --- | --- |
| Snapshot mapping, formatting, summary, period maths | `snapshot.test.ts` |
| Status bar text, accents, progress | `statusBarPresenter.test.ts` |
| Settings defaults, clamping, polling rules | `settings.test.ts` |
| Intervals, backoff, gate | `refreshPolicy.test.ts` |
| Contrast, colour parsing, accent selection | `contrast.test.ts` |
| Progress bar maths, feedback timing | `layout.test.ts` |
| Key resolution, masking | `keyResolution.test.ts` |
| HTTP client, response classification | `openRouterClient.test.ts` |
| Controller orchestration, budget warning | `usageController.test.ts` |
| Popup rows, bar, actions, lifecycle | `usagePopup.test.ts` |

The tests cover the logic only; `src/ui` and `src/extension.ts` are thin by design, holding no logic
that is not already tested through `src/services`.
