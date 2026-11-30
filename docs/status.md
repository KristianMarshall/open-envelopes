# Status

Last updated 2026-11-30 (v2.33.1). One place for what is open; the history is in `features/` and `archive/`. Bugs: `KNOWN_ISSUES.md`.

## In progress

- **Re-run the full e2e suite and re-record screenshots for v2.32.3 to v2.33.1** (on the user's machine): pushed to dev without a full `yarn test` run; the getting-started, Settings and layout tests passed in the cloud session, but its screenshots were recorded with other fonts. Re-record `getting-started*`, `settings-budget` and `settings-display` (and look at every diff) with `yarn test:update`, then run `yarn test`.
- **Self-hosting: nightly backups and automatic updates with rollback** (built 2026-11-27, on dev in v2.28.0, waiting for a test on a real install). [plan](plans/backups-and-auto-updates.md)
- **Self-hosting: Docker health checks, phase 1** (built 2026-11-27, on dev in v2.28.0, waiting for a test on a real install): `/api/health`, checks and start order in the all-in-one and prod compose files, `up --wait` in the update and restore scripts. Phase 2 (acting on "unhealthy") decided later. [plan](plans/health-checks.md)
- **Open the budget from anywhere with Tailscale Funnel (MVP)** (started 2026-11-27): a setup code for the first account, a Tailscale sidecar in the self-hosting compose, the real client IP behind two proxies. [plan](plans/remote-access-tailscale.md)
- **Prebuilt images and a Docker-only install** (started 2026-11-27): images on GHCR from `master`, a setup image that runs the same scripts with one `docker run`. Next: a setup page in the browser. [plan](plans/prebuilt-images.md)

## Next (agreed or obvious, not started)

- **Self-hosting: backups copied to other devices** (to plan next): the nightly backups only live on the server today, so a lost disk loses them too.
- **Charts from the Transactions grid: the charts panel is cramped on the inner screen** (later; needs a look on the Fold). [plan](plans/grid-charts.md)

## Ideas (not planned)

- **The user guide in the app:** a Help page showing `docs/user/guide.md` with its screenshots (needs a markdown renderer, a new dependency). The getting-started button could then link to it. Noted in [starter budget](features/starter-budget.md).
- **README: an "Advanced: your own reverse proxy" section** (SWAG, Caddy, Traefik): join the proxy's network instead of publishing port 3000, a sample SWAG config with the MCP paths, `CORS_ORIGIN` and `TRUST_PROXY_HOPS=2`. Noted in [backups and auto-updates](plans/backups-and-auto-updates.md) ("Later").
- **Suggested transactions based on history.** The system will analyze the user's transaction history and suggest potential transactions. shows up like pending but with a sparkle icon, and the user can accept or reject them.
- **Predicted envelope balance at end of month based on spending/saving.** The system will use the user's spending and saving patterns to predict their envelope balance at the end of the month. or potentially future months, with a chart showing the prediction and the actual balance.
- **Zoom and pan on charts** (MUI X Charts Pro, which Premium includes): pinch or drag to zoom, a slider under the axis, everywhere, for tight charts on phones especially.
- **Net Worth's settings in Settings,** with a link from the Net Worth page, like the other pages' settings.
- **Portfolio: tax reports,** only if a user asks. Realized gains per year are worked out already.

## Parked

- **Formulas in Budget Config: the rest** (not yet, 2026-11-25): references typed on a phone, `GROUP()`, the delete warning, formulas on the Dashboard, saving results changed from another tab. [plan](plans/budget-config-formulas.md)
- **Touch path for bulk edit** (maybe never: bulk edits are done at a computer). Fill handle and paste are desktop only; an "Edit selected" dialog was the first idea. [bulk-edit](features/bulk-edit.md)
- **Conflict check (409) for undo,** which would let the history survive a reload. [global-undo](features/global-undo.md)
- **Parallel `interactions` e2e tests,** about 7 down to 5 minutes for 2 to 3 days of work. [test-speedup](features/test-speedup.md)

## Done (newest first)

| Version      | What                                                                                                                                                                                 | Doc                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 2.33.1       | Getting started: Hide this and the checklist opening by itself once are per user (saved on your account) instead of per device; a device that had hidden it carries that over | [optional next steps](features/getting-started-next-steps.md) |
| 2.33.0       | Getting started: "You're set up" opens when setup finishes, then optional steps (transactions, install the app, net worth, investments, invite someone, automatic updates), done in any order, that tick themselves off or can be skipped for the whole household; the button reads "Optional steps · 1 of 5" until each is done or skipped, and Settings > Display brings skipped ones back | [optional next steps](features/getting-started-next-steps.md) |
| 2.32.3       | Getting started: the checklist opens from a button in the bottom-right corner instead of the top bar's "?", grows out of it and stays open between pages (on a phone a link closes it); Budget Config's pay panel back at the top, and with the pay above the table To Allocate sticks under the top bar; scroll bars follow light or dark mode instead of always dark | [starter budget](features/starter-budget.md) |
| 2.32.2       | Getting started polish: each step links to where it's done, the checklist shrinks to a bar on another page, steps count as done only with money and budgets, Hide this asks and Settings > Display can show it again; Settings' tables one width, Budget Config's pay above the table or docked; docked panels start below the top bar | [starter budget](features/starter-budget.md) |
| 2.32.1       | Reload on the new-version snackbar works on a page opened with a hard refresh | [update now and reload](features/update-now-and-reload.md) |
| 2.32.0       | A new version of the app shows as a snackbar ("A new version of the app is ready", Reload) instead of needing a second refresh; Update now installs a new version at once from the top bar or Settings (the updater checks every 30 seconds) | [update now and reload](features/update-now-and-reload.md) |
| 2.31.0       | Getting started: a "?" in the top bar opens a checklist (accounts, pay, envelopes, Got Paid) that ticks itself off, with starter accounts and $0 starter envelopes, each one undo step | [starter budget](features/starter-budget.md) |
| 2.30.0       | Your own colours: an accent (six swatches or a custom colour), tinted side panels and the accent top bar in dark mode, saved to your account | [user theming](features/user-theming.md) |
| 2.29.0       | Settings is a list of sections in groups: beside the open section on the desktop, a list then the section with a back arrow on the Fold; Budget Config moves to `/settings/budget` | [settings navigation](features/settings-navigation.md) |
| 2.27.0       | The assistant knows the page you're on and how the chat sits on screen, reads the table on screen (`read_screen`) and the user guide (`read_user_guide`, with its "The idea" in every prompt), and asks before moving you to another page; the user guide filled out (Budget Config and formulas, how Got Paid divides pay, Transactions tools, Settings) | [plan](features/assistant/plan.md), [guide](user/guide.md) |
| 2.26.0       | Household memory for the assistant; large screenshots cut into slices; Net Worth's change over a dragged span                                                                        | [household memory](features/assistant/household-memory.md), [slicing](features/assistant/image-slicing.md)           |
| 2.25.0       | Portfolio stock splits (real prices, a hint for a split not entered)                                                                                                                 | [stock splits](features/portfolio-stock-splits.md)                                                                   |
| 2.24.0       | The assistant's Portfolio tools                                                                                                                                                      | [portfolio tools](features/assistant/portfolio-tools.md)                                                             |
| 2.23.x       | Saved table and chart layouts; budget to Portfolio transfers (funding envelope); investment accounts' starting balance; trade times and the Portfolio user guide                     | [saved layouts](features/saved-layouts.md), [transfers](features/budget-portfolio-transfers.md)                      |
| 2.22.x       | Portfolio tracker; formulas in Budget Config; charts from the Transactions grid                                                                                                      | [portfolio](features/portfolio-tracker.md), [formulas](plans/budget-config-formulas.md), [charts](plans/grid-charts.md) |
| 2.21.0       | Passkey-first sign-in (usernameless, autofill), legacy login removed; Settings > Users with invite and reset links, your passkeys; Budget Config list view; abbreviated token counts | [login-and-users](features/login-and-users.md), [list-view](features/list-view.md)                                   |
| 2.20.x       | First-time setup with the assistant; delete envelope groups; long chats keep working                                                                                                 | [setup guide](features/assistant/setup-guide.md)                                                                     |
| 2.19.x       | Self-hosting (compose, setup script, README, guide); images and CSV in the assistant; Approve all                                                                                    | [self-hosting](ops/self-hosting.md), [images](features/assistant/images.md)                                          |
| 2.18.x       | Assistant panel polish, drawer beside the page, QA fixes                                                                                                                             | [panel polish](features/assistant/panel-polish.md)                                                                   |
| 2.12 to 2.18 | Budget assistant: read tools, approved writes, MCP and OAuth, providers, memory, undo, views and charts                                                                              | [plan](features/assistant/plan.md)                                                                                   |
| 2.16, 2.17   | Global undo and redo                                                                                                                                                                 | [global-undo](features/global-undo.md)                                                                               |
| 2.10, 2.11   | Bulk delete, fill handle and paste, list view on phones                                                                                                                              | [bulk-edit](features/bulk-edit.md), [list-view](features/list-view.md)                                               |
| 2.9.0        | Got Paid rework, monthly budgets, known-issues batch                                                                                                                                 | [got-paid](features/got-paid-rework.md)                                                                              |
| 2.8.0        | Faster e2e tests (parallel read-only projects, tags, 7 devices)                                                                                                                      | [test-speedup](features/test-speedup.md)                                                                             |
