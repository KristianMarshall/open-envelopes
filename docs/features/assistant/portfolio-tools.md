# Portfolio tools for the assistant

**Status: on `dev` (2.24.0, 2026-11-23).** Tested with the scripted mock model
and mock prices; not yet with a real model or Yahoo.

The assistant can do everything on the Portfolio that the page can. Every
change goes through the existing approval card, and the same query functions
as the routes, so it can't do what the API refuses. MCP gets the same tools
(`budget:read` and `budget:write`), as it does for the rest of the budget.

## Tools

20 new tools (7 read, 13 change), plus additions to the two browser tools
`open_page` and `set_grid_view`. That takes the assistant from 48 tools to 68:
23 read, 42 change and 3 browser.

**Read (no approval)**

| Tool | What it answers | Calls |
| ---- | --------------- | ----- |
| `get_portfolio` | Accounts' value, cash, gains and holdings on a date, optionally one account. Leaves out the page's activity list and daily history | `snapshot` |
| `list_portfolio_activity` | Activities by account, security, type and dates, with a limit. A row from a funding envelope is marked as from the budget, with its `transactionID` | `readActivities` |
| `portfolio_value_history` | Value over a date range, by month end unless asked for days | `snapshot`'s history |
| `list_securities` | The saved securities and their IDs | `snapshot`'s securities |
| `search_securities` | Yahoo's matches for a name or symbol | `search` |
| `preview_funding_envelope` | What linking an envelope would bring in, and what would count twice | `previewFunding` |
| `preview_net_worth_link` | The manual entries a link would replace, and its token | `previewLink` |

**Change (approval card)**

| Tool | Does | Undo |
| ---- | ---- | ---- |
| `create_portfolio_activities` | 1 to 100 trades, deposits, withdrawals or dividends, all or nothing | One step |
| `update_portfolio_activity` | A partial edit; the amount, rate and fee work each other out as in the grid | Yes |
| `delete_portfolio_activities` | 1 to 100, all or nothing | One step |
| `create_investment_account` | With an optional starting balance | Yes |
| `update_investment_account` | Rename, hide or show | Yes |
| `delete_investment_account` | Refused while linked, as on the page | Yes |
| `add_security` | Saves a symbol so a trade can use it | No |
| `set_closing_price` | A manual close for a day | No |
| `refresh_portfolio_prices` | Fetches prices; never replaces a manual close | No |
| `link_funding_envelope`, `unlink_funding_envelope` | The funding envelope | No |
| `link_net_worth_item` | Needs the preview's token; **replaces manual entries**, so it is marked destructive | No |
| `unlink_net_worth_item` | Generated entries become manual ones | No |

**Browser (changes only the view)**

- `open_page` gets `portfolio` and `portfolio_activity` (the Activity tab).
- `set_grid_view` gets the `portfolio_activity` grid: filters, sorting, grouping
  and totals, by the names the user sees.

## Decisions

1. **One bulk create instead of a single and a bulk tool.** It also makes a
   pasted or attached broker CSV workable through the chat.
2. **No undo where the page has none** (prices, securities, the two links). The
   approval card's summary is the check. With the setting on "Allow" instead of
   "Ask before changes" these run at once, as every write tool does today.
3. **The holdings grid stays out of `set_grid_view`.** Its pinned total doesn't
   follow a filter, so a filtered view would show a wrong total. `get_portfolio`
   and `show_chart` answer those questions.
4. **Budget rows stay read-only here.** The assistant changes them with the
   transaction tools, and the prompt says so.
5. **Stock splits and USD cash stay unsupported.** The prompt tells the
   assistant to say so instead of faking a split with a sell and a buy, which
   would book a false gain. (Splits came later, as a Split activity the tools
   take: see [portfolio-stock-splits.md](../portfolio-stock-splits.md).)

6. **Same-day order in a bulk create** (settled while building): rows go in by
   date, a day's buys before its sales, unless fill times say otherwise. So a
   same-day sale and rebuy with no fill times gets its average cost worked out
   as buy first; the tool asks the model to send fill times when order matters.
7. **`refresh_portfolio_prices` forces a fetch,** like the page's Refresh
   button, except for an MCP token with `budget:read` only, which may call it
   (`mcpScope: "budget:read"`, for a morning brief from a read-only agent) but
   doesn't force it, so calls within the hour skip Yahoo
   ([plan](../../plans/mcp-read-only-consent.md)).
8. **A failed Net Worth sync after a saved change is logged, not reported as a
   failure,** so the model doesn't retry and add the trade twice.

## Groundwork in the existing code

- **Shared checks.** Three rules live only in `Routes/Portfolio.route.js` and a
  tool must not skip them: `localToday` (within a day of the server; the chat
  only checks that it is a date) moves to `utils/common.js`, `closingPrice`
  into `saveManualPrice`, and the future-date check into `refreshPrices`.
- **All-or-nothing create.** `saveActivity` owns its transaction and checks the
  ledger per row, so a sale listed before its buy would be refused. Split out
  the write, and add `createActivities(rows, source)`: one transaction, the
  ledgers checked once after every row is in.
- **Undo of several activities.** Rows are restored one at a time from the top
  of the grid, which is newest first, so a sale is restored before its buy and
  refused (see `KNOWN_ISSUES.md`). Add `restoreMany` to the undo resources,
  backed by `createActivities`. Bulk delete and the new tools both need it.
- **Account undo.** The `portfolioAccount` resource uses the grid's field names,
  so `assistantUndoStep.js` needs a `rowOf` entry, as `catGroup` has.
- **The tool rule test** expects only `delete_*` tools to be destructive; it
  gets `link_net_worth_item` as the one exception.
- **The Activity tab** is local state in `Portfolio.jsx`. It moves to `?tab=`,
  so `open_page` can reach it.

## Phases

| # | Work | Effort |
| - | ---- | ------ |
| 1 | Groundwork above, with unit tests | 0.5 day |
| 2 | Read tools, labels, system prompt | 0.5 day |
| 3 | Change tools, undo recording, mock model phrases | 1 day |
| 4 | Browser tools: the tab in the URL, the grid registered | 0.5 day |
| 5 | API and e2e tests, `AGENTS.md`, full suite | 0.5 to 1 day |

About 3 to 3.5 days. One Opus agent in sequence, since the phases share files.

## Tests

- **Unit:** every new input, bulk create with a sale listed first, a refused
  row leaving nothing, the shared checks.
- **API** (`specs/api.spec.js`): the restore route's refusals.
- **E2e** (`@assistant`, `@portfolio`, mock model): a trade approved and undone,
  a bulk create undone in one step, a bulk delete of a buy and its sale undone,
  a denied change, the Activity tab opened and filtered, one preview-and-link.

## Risks

- About 20 more tool descriptions go with every model call. Anthropic's prompt
  caching absorbs most of it; other providers charge for it each time.

## Out of scope

Stock splits, USD cash, a dedicated CSV import screen, tax reports.
