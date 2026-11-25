# Status

Last updated 2026-11-24 (v2.25.0). One place for what is open; the history is in `features/` and `archive/`. Bugs: `KNOWN_ISSUES.md`.

## In progress

- **Portfolio tracker**: on `master` (2.22.2). CAD cash ledger, CAD/USD securities, saved Yahoo prices, month-end Net Worth sync. Activities are entered inline (a trade's CAD amount works itself out from shares, price, fee and the day's USD/CAD rate; a typed amount works out the rate or fee, live while editing), and investment accounts are rows in Settings > Accounts with an Investment box; the page shows in the sidebar once one exists. The value chart has a lines/stacked switch and a brush that shows the change over a dragged span. First milestone: match a Questrade statement (the user's check). What's left is the plan's "Left to do". [plan](plans/portfolio-tracker.md)
- **Formulas in Budget Config**: on `master` (2.22.2). The QA pass is done: a first `=` gets the formula editor, no `NaN`, the rows scroll under the formula bar, and the phone dialog keeps, shows and takes a formula. One question for the user (references on a phone), then `GROUP()`, the delete warning, formulas on the Dashboard, saving results changed from another tab. [plan](plans/budget-config-formulas.md)
- **Charts from the Transactions grid**, and the assistant reaching for charts and grid views instead of listing numbers: on `master` (2.22.2). The feedback is done: the grid keeps five rows under the chart, a Reset view button, the panel's headings in dark mode, the grouped column no longer shows twice. Left: the charts panel is cramped on the inner screen (needs a look on the Fold). [plan](plans/grid-charts.md)
- **Saved table and chart layouts,** per device: columns (widths, order, hidden, pinned) and chart switches, with a reset per table in Settings > Display. On `dev` (2.23.0), to try on the Fold. [design](features/saved-layouts.md)
- **Investment accounts: a starting balance** (a Deposit), and the Investment box beside Hidden. On `dev` (2.23.0). [design](features/saved-layouts.md)
- **Budget to Portfolio transfers:** an envelope funds an investment account, and its transactions show as cash in the Portfolio. On `dev` (2.23.0), for the user to try with their real envelope. [design](features/budget-portfolio-transfers.md)
- **Portfolio: trade times and the user guide.** A buy or sell's time is picked in the Date column, and the guide has a Portfolio section. On `dev` (2.23.1), to try on the Fold.
- **The assistant's Portfolio tools:** everything the page can do, with changes behind the approval card (48 tools to 68). On `dev` (2.24.0), to try with a real model. [design](features/assistant/portfolio-tools.md)
- **Portfolio: stock splits,** a typed Split activity with its ratio, real (un-adjusted) prices re-fetched once, a hint when Yahoo lists a split that isn't entered, and shorter tool errors in the assistant panel. On `dev` (2.25.0): open the Portfolio once to re-fetch the prices, then add the splits its note lists. [design](features/portfolio-stock-splits.md)

## Next (agreed or obvious, not started)

- **Household memory for the assistant.** Notes are Household (every member's assistant knows them: how an envelope works, pay, bills) or Personal (how one person likes help), and the prompt says who is talking and who shares the budget. Planned (questions answered 2026-11-24), waiting to be built: about a day, one Opus subagent. [plan](plans/household-memory.md)

- **Large screenshots in the assistant: slicing.** A tall or wide screenshot (a bank's transaction list, a statement table) is cut in the browser into overlapping slices the model reads at full size, instead of being shrunk to 1568px and unreadable. Planned (questions answered 2026-11-24), waiting to be built: about half a day, one Sonnet subagent. [plan](plans/assistant-image-slicing.md)

- **Touch path for bulk edit.** Fill handle and paste are desktop only; phones and tablets need another way (an "Edit selected" dialog was the first idea). [bulk-edit](features/bulk-edit.md)

## Ideas (not planned)

- **Suggested transactions based on history.** The system will analyze the user's transaction history and suggest potential transactions. shows up like pending but with a sparkle icon, and the user can accept or reject them.
- **Predicted envelope balance at end of month based on spending/saving.** The system will use the user's spending and saving patterns to predict their envelope balance at the end of the month. or potentially future months, with a chart showing the prediction and the actual balance.
- **The assistant knows the page you're on and your screen.** Today it can't tell which page is open or whether it's a phone. With that it could chart or filter the open page's grid when there's room (or offer to move you there, on your OK), and keep everything inline in the chat on a phone, where the panel covers the page.
- **The assistant looks things up in the user guide.** Like its first-time setup guide, a read-only tool that searches `docs/user/guide.md` when it doesn't know how a feature works. Worth it once the guide covers the newer features (the Portfolio's section is written).
- **Zoom and pan on charts** (MUI X Charts Pro, which Premium includes): pinch or drag to zoom, a slider under the axis, everywhere, for tight charts on phones especially.
- **Net Worth's settings in Settings,** with a link from the Net Worth page, like the other pages' settings.
- **Net Worth's chart shows the change over a dragged span,** like the Portfolio's chart.
- **Self-hosting: prebuilt images on a registry** (GHCR), if more people self-host. [self-hosting](ops/self-hosting.md)
- **Portfolio: tax reports,** only if a user asks. Realized gains per year are worked out already.

## Parked

- **Conflict check (409) for undo,** which would let the history survive a reload. [global-undo](features/global-undo.md)
- **Parallel `interactions` e2e tests,** about 7 down to 5 minutes for 2 to 3 days of work. [test-speedup](features/test-speedup.md)

## Done (newest first)

| Version      | What                                                                                                                                                                                 | Doc                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 2.22.x       | Portfolio tracker; formulas in Budget Config; charts from the Transactions grid                                                                                                      | [portfolio](plans/portfolio-tracker.md), [formulas](plans/budget-config-formulas.md), [charts](plans/grid-charts.md) |
| 2.21.0       | Passkey-first sign-in (usernameless, autofill), legacy login removed; Settings > Users with invite and reset links, your passkeys; Budget Config list view; abbreviated token counts | [login-and-users](features/login-and-users.md), [list-view](features/list-view.md)                                   |
| 2.20.x       | First-time setup with the assistant; delete envelope groups; long chats keep working                                                                                                 | [setup guide](features/assistant/setup-guide.md)                                                                     |
| 2.19.x       | Self-hosting (compose, setup script, README, guide); images and CSV in the assistant; Approve all                                                                                    | [self-hosting](ops/self-hosting.md), [images](features/assistant/images.md)                                          |
| 2.18.x       | Assistant panel polish, drawer beside the page, QA fixes                                                                                                                             | [panel polish](features/assistant/panel-polish.md)                                                                   |
| 2.12 to 2.18 | Budget assistant: read tools, approved writes, MCP and OAuth, providers, memory, undo, views and charts                                                                              | [plan](features/assistant/plan.md)                                                                                   |
| 2.16, 2.17   | Global undo and redo                                                                                                                                                                 | [global-undo](features/global-undo.md)                                                                               |
| 2.10, 2.11   | Bulk delete, fill handle and paste, list view on phones                                                                                                                              | [bulk-edit](features/bulk-edit.md), [list-view](features/list-view.md)                                               |
| 2.9.0        | Got Paid rework, monthly budgets, known-issues batch                                                                                                                                 | [got-paid](features/got-paid-rework.md)                                                                              |
| 2.8.0        | Faster e2e tests (parallel read-only projects, tags, 7 devices)                                                                                                                      | [test-speedup](features/test-speedup.md)                                                                             |
