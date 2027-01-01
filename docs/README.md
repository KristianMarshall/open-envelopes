# Docs

Where things are. For what is being worked on, see [status.md](status.md).

| Folder | What it holds |
| --- | --- |
| [user/](user/) | The user guide and its screenshots (`guide.md`). |
| [ops/](ops/) | Running the app: [self-hosting](ops/self-hosting.md), [deploying through the runner](ops/deploy-runner.md), [hosting households at home](ops/hosting-households.md), [the public demo](ops/public-demo.md), [the app on Google Play](ops/google-play.md), [when something breaks](ops/when-something-breaks.md). |
| [features/](features/) | Design docs of what is built, kept for the reasons behind the choices. How it works now lives in `code/` (the area guides; `AGENTS.md` lists them). |
| [code/](code/) | Area guides: how each part of the code works now, read by agents when a task touches it ([agents log](agents-log.md): how agents did). |
| [plans/](plans/) | Ideas and plans not built yet (or parked). |
| [archive/](archive/) | Finished prototypes, QA passes and reviews. Read-only history. |

## Features

- Assistant: [plan](features/assistant/plan.md) (start here), [spike](features/assistant/spike.md), [OAuth and MCP spike](features/assistant/oauth-spike.md), [images](features/assistant/images.md), [slicing large screenshots](features/assistant/image-slicing.md), [first-time setup](features/assistant/setup-guide.md), [panel polish](features/assistant/panel-polish.md), [Portfolio tools](features/assistant/portfolio-tools.md), [household memory](features/assistant/household-memory.md), [MCP read-only consent](features/mcp-read-only-consent.md)
- [Sign-in rework, users and one-time links](features/login-and-users.md)
- [Sign in with another device](features/sign-in-with-another-device.md)
- [Deleting your own account](features/account-deletion.md)
- [Global undo and redo](features/global-undo.md)
- [Bulk delete, fill handle and paste](features/bulk-edit.md)
- [List view on phones](features/list-view.md)
- [Got Paid rework](features/got-paid-rework.md)
- [Paydays and the third paycheque](features/paydays.md)
- [Faster end-to-end tests](features/test-speedup.md)
- [Saved table and chart layouts](features/saved-layouts.md)
- [Budget to Portfolio transfers](features/budget-portfolio-transfers.md)
- [Stock splits in the Portfolio](features/portfolio-stock-splits.md)
- [How each holding is doing](features/portfolio-holdings.md)
- [Portfolio tracker](features/portfolio-tracker.md)
- [Formulas in Budget Config](features/budget-config-formulas.md) (first slice; the rest is parked)
- [Charts from the Transactions grid](features/grid-charts.md)
- [Settings navigation](features/settings-navigation.md)
- [User colours](features/user-theming.md)
- [Row highlighting in the grids](features/row-highlighting.md)
- [Privacy mode](features/privacy-mode.md)
- [Import transactions from a CSV file](features/csv-import.md)
- [Suggested transactions](features/suggested-transactions.md)
- [Web search for the budget assistant](features/assistant-web-search.md)
- [Starter budget and getting started](features/starter-budget.md), [optional next steps](features/getting-started-next-steps.md), [guided tours](features/getting-started-tour.md), [round 2](features/getting-started-round-2.md), [round 3](features/getting-started-round-3.md), [sample budget](features/sample-budget.md)
- Self-hosting: [remote access with Tailscale Funnel](features/remote-access-tailscale.md), [prebuilt images and a Docker-only install](features/prebuilt-images.md), [Docker health checks](features/health-checks.md), [a new version on refresh and Update now](features/update-now-and-reload.md), [backups on the household's devices and restore in the app](features/device-backups.md), [one compose file for the dev and prod stacks](features/compose-files.md), [a clear message when the server can't be reached](features/server-unreachable.md)

## Plans

- [Earning from the app](plans/monetization.md): the promise, the supporter licence and the hosted plans; decided, not built.
- [The website](plans/website.md): the public pages are live; the phases after them aren't started.
- [An admin page for the hosted households](plans/households-admin.md): seeing, backing up, updating and inviting them is built; restoring and reset links are left.
- [Telling people about it](plans/marketing.md): the stages, from the family beta to the launch.
- [The app in the App Store and on Google Play](plans/app-stores.md): the Android app is ready for Google's test; the iPhone is later.
- [Loans and credit cards](plans/loans-and-cards.md): loans on Net Worth are built; credit cards are not started.
- [Ideas from Aspire Budgeting](plans/ideas-from-aspire.md): what we might add. Spending reports and the bill calendar are built.
- [Backups and automatic updates](plans/backups-and-auto-updates.md): shipped; waiting only for a rollback to be seen on a real install.

## Archive

- [Code review, Nov 2026](archive/code-review-2026-11.md)
- QA passes: [15 Nov](archive/qa/qa-dev-2026-11-15.md), [16 Nov](archive/qa/qa-dev-2026-11-16.md)
- Prototypes: [fill handle](archive/prototypes/fill-handle.md), [budget formulas](archive/prototypes/budget-config-formulas-prototype.md)

## Conventions

- Every doc has a `**Status: …**` line under its title: `idea`, `planned`, `in progress`, `parked`, `shipped`, `reference` or `archived`.
- Lifecycle: a plan starts in `plans/`; when it ships it moves to `features/` (status updated); prototypes, QA passes and reviews go to `archive/` once their findings are fixed or listed in `status.md`.
- `status.md` is the one place that says what is open. Update it in the same commit as the work. Known bugs stay in `KNOWN_ISSUES.md`.
- Put how-it-works text in the area guides (`code/`), not in a plan; a plan keeps the reasons.
