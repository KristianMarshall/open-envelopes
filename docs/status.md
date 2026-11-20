# Status

Last updated 2026-11-19 (v2.20.4). One place for what is open; the history is in `features/` and `archive/`. Bugs: `KNOWN_ISSUES.md`.

## In progress

Nothing recorded. Add a line here with the branch when work starts.

## Next (agreed or obvious, not started)

- **Abbreviate token counts** in the assistant panel (1.2k instead of 1,234). Small; `eb-frontend/src/Assistant/usage.js` and the bubble.
- **Touch path for bulk edit.** Fill handle and paste are desktop only; phones and tablets need another way (an "Edit selected" dialog was the first idea). [bulk-edit](features/bulk-edit.md)
- **List view cards for Budget Config and Accounts** (envelopes, accounts, edited in dialogs). [list-view](features/list-view.md)

## Ideas (not planned)

- **Portfolio tracker**, probably its own tab next to Net Worth: pull in stock prices automatically, work out the net worth of the investments, maybe tie them to an envelope. Needs a plan (price source, which holdings model, how it meets the envelope balance) before any work.
- **Improved login flow**, remembering your user(remember me) and prompting for passkey immediately.
- **User Management** add and remove users reset passkeys etc
- **Assistant: the grid's own chart panel** (`chartsIntegration`); only the chart drawn in the chat exists. [assistant plan](features/assistant/plan.md)
- **Self-hosting: prebuilt images on a registry** (GHCR), if more people self-host. [self-hosting](ops/self-hosting.md)

## Parked

- **Formulas in Budget Config.** The prototype works and the design is agreed; wanted a growing formula box, a live result and click-to-reference. About 4 to 5 days. [plan](plans/budget-config-formulas.md)
- **Conflict check (409) for undo,** which would let the history survive a reload. [global-undo](features/global-undo.md)
- **Parallel `interactions` e2e tests,** about 7 down to 5 minutes for 2 to 3 days of work. [test-speedup](features/test-speedup.md)

## Loose ends from reviews

- The code review's "Smaller things" were not worked through: dead code (`eb-backend/db/oldQueries.js`, `rotateArray`), the license import from `@mui/x-license-pro` (should be `@mui/x-license`), the legacy login path (about 400 lines and two dependencies, if the user's passkey has no `webAuthnPublicKey`), `multipleStatements: true` on the shared pool. The SSE heartbeat is done. [review](archive/code-review-2026-11.md)

## Done (newest first)

| Version      | What                                                                                                    | Doc                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 2.20.x       | First-time setup with the assistant; delete envelope groups; long chats keep working                    | [setup guide](features/assistant/setup-guide.md)                            |
| 2.19.x       | Self-hosting (compose, setup script, README, guide); images and CSV in the assistant; Approve all       | [self-hosting](ops/self-hosting.md), [images](features/assistant/images.md) |
| 2.18.x       | Assistant panel polish, drawer beside the page, QA fixes                                                | [panel polish](features/assistant/panel-polish.md)                          |
| 2.12 to 2.18 | Budget assistant: read tools, approved writes, MCP and OAuth, providers, memory, undo, views and charts | [plan](features/assistant/plan.md)                                          |
| 2.16, 2.17   | Global undo and redo                                                                                    | [global-undo](features/global-undo.md)                                      |
| 2.10, 2.11   | Bulk delete, fill handle and paste, list view on phones                                                 | [bulk-edit](features/bulk-edit.md), [list-view](features/list-view.md)      |
| 2.9.0        | Got Paid rework, monthly budgets, known-issues batch                                                    | [got-paid](features/got-paid-rework.md)                                     |
| 2.8.0        | Faster e2e tests (parallel read-only projects, tags, 7 devices)                                         | [test-speedup](features/test-speedup.md)                                    |
