# Docs

Where things are. For what is being worked on, see [status.md](status.md).

| Folder | What it holds |
| --- | --- |
| [user/](user/) | The user guide and its screenshots (`guide.md`). |
| [ops/](ops/) | Running the app: [self-hosting](ops/self-hosting.md), [deploying through the runner](ops/deploy-runner.md). |
| [features/](features/) | Design docs of what is built, kept for the reasons behind the choices. How it works now lives in `AGENTS.md`. |
| [plans/](plans/) | Ideas and plans not built yet (or parked). |
| [archive/](archive/) | Finished prototypes, QA passes and reviews. Read-only history. |

## Features

- Assistant: [plan](features/assistant/plan.md) (start here), [spike](features/assistant/spike.md), [OAuth and MCP spike](features/assistant/oauth-spike.md), [images](features/assistant/images.md), [slicing large screenshots](features/assistant/image-slicing.md), [first-time setup](features/assistant/setup-guide.md), [panel polish](features/assistant/panel-polish.md), [Portfolio tools](features/assistant/portfolio-tools.md), [household memory](features/assistant/household-memory.md)
- [Sign-in rework, users and one-time links](features/login-and-users.md)
- [Global undo and redo](features/global-undo.md)
- [Bulk delete, fill handle and paste](features/bulk-edit.md)
- [List view on phones](features/list-view.md)
- [Got Paid rework](features/got-paid-rework.md)
- [Faster end-to-end tests](features/test-speedup.md)
- [Saved table and chart layouts](features/saved-layouts.md)
- [Budget to Portfolio transfers](features/budget-portfolio-transfers.md)
- [Stock splits in the Portfolio](features/portfolio-stock-splits.md)
- [Portfolio tracker](features/portfolio-tracker.md)

## Plans

These are built and on `master`, with work left; each plan's last section says what.

- [Formulas in Budget Config](plans/budget-config-formulas.md) and its [prototype findings](plans/budget-config-formulas-prototype.md)
- [Charts from the Transactions grid](plans/grid-charts.md)

## Archive

- [Code review, Nov 2026](archive/code-review-2026-11.md)
- QA passes: [15 Nov](archive/qa/qa-dev-2026-11-15.md), [16 Nov](archive/qa/qa-dev-2026-11-16.md)
- [Fill handle prototype](archive/prototypes/fill-handle.md)

## Conventions

- Every doc has a `**Status: …**` line under its title: `idea`, `planned`, `in progress`, `parked`, `shipped`, `reference` or `archived`.
- Lifecycle: a plan starts in `plans/`; when it ships it moves to `features/` (status updated); prototypes, QA passes and reviews go to `archive/` once their findings are fixed or listed in `status.md`.
- `status.md` is the one place that says what is open. Update it in the same commit as the work. Known bugs stay in `KNOWN_ISSUES.md`.
- Put how-it-works text in `AGENTS.md`, not in a plan; a plan keeps the reasons.
