# First-time setup with the assistant

**Status: shipped** (2.20.0). Summary in AGENTS.md, "First-time setup (guide)".

Plan for v2.20.0. A new user with a model connected can say "set up my budget"
and the assistant walks them through it: accounts, at least a month of
transactions (a photo of the statement, a CSV export, or typed in), then
envelopes and budgets worked out from that spending. The imported month is
the **beginning of the budget**, not only material for the analysis: the
transactions stay, the envelopes are filled for that month, and at the end
the accounts match the bank.

## How the assistant knows the procedure

Like a skill in Claude Code: the procedure is a markdown file the model loads
when it needs it, so it costs no tokens in every other chat.

- `eb-backend/Assistant/guides/first-time-setup.md`: the procedure, written
  for the model (below).
- Tool `read_setup_guide` (read-only, no input, `tools/guides.js`) returns the
  file's text.
- One line in the system prompt: if the budget has no envelopes besides
  Available to Budget, or the user asks to set up or rebuild their budget,
  call `read_setup_guide` first and follow it.
- A starter suggestion in the empty chat: "Set up my budget".
- Over MCP the file is also an MCP **prompt** (`first-time-setup`,
  `server.registerPrompt` in `mcp.js`), so Claude Code and Claude Desktop
  offer it as a slash command. The tool is there too, like every tool.
- One guide, so no general "skills" loader. If a second guide comes, the tool
  can take a name then.

## The procedure (what the guide file says)

1. Ask which accounts they have and the date to start from (the first day of
   the oldest statement they will share). Create each account with
   `startingBalance` = the statement's **opening balance on that date** and
   `startingDate` = that date. Not today's balance: the imported transactions
   bring it to today's.
2. Ask for the transactions since that date, per account: a photo or
   screenshot of the statement (several pages: up to 4 images a message), a
   CSV export, or typed in. Read them all before changing anything.
3. Work out the envelopes: group the spending (rent, groceries, gas, phone,
   subscriptions, eating out...), the bills that come less often than monthly
   (insurance, car registration: yearly or other frequency), and the income
   (amount and how often: weekly, bi-weekly, semi-monthly, monthly). Propose
   groups, envelopes, budgets and frequencies in a short table with the reason
   for each ("Groceries: $612 over 9 trips last month, $625 a month"), plus
   the paycheque amount and frequency. Ask for changes. Create nothing until
   the user agrees.
4. Create the groups and envelopes, set the pay in Budget Config's terms
   (Available to Budget's budget and frequency), then import the transactions
   with `create_transactions`, each already in its envelope, income in
   Available to Budget, transfers between their own accounts in Account
   Transfer. Vendors by name (`vendorName`); new ones are added. At most 100
   a call; the card shows the count and totals, so ask the user to compare
   them with the statement.
5. Run Got Paid on each paycheque's date, oldest first (`got_paid` with
   `date`).
6. Check: each account's balance (`list_accounts`) against the statement's
   closing balance; say which differ and by how much. Name the envelopes that
   are red and suggest a move from one that has money left.
7. Remember the pay schedule, the vendor-to-envelope choices that weren't
   obvious, and anything the user turned down.
8. Tell them what to do from now on (add transactions as they spend, Got Paid
   when paid), in three lines.

Rules in the file: never invent a transaction or an amount that isn't on the
statement; ask when a line can't be read; amounts signed as everywhere else.

## Changes the app needs

### 1. A start date for an account's starting balance

`createStartTransaction` always dates the starting balance today, so a month
of earlier transactions on top of it would count twice.

- `POST`/`PATCH /api/account` and `create_account`/`update_account` take an
  optional `startingDate` (yyyy-MM-dd, `parseISODate`; not in the future).
  The start transaction gets that date; without one it stays today (the
  route: the server's date as now; the tool: `ctx.today`).
- A PATCH with `startingDate` moves the existing start transaction's date
  (400 if the account has none and no `startingBalance` comes with it).
- `GET` returns `startingDate` with `startingBalance`.
- Settings > Accounts doesn't show it yet (later, if manual users want it).

### 2. Got Paid on a date

`got_paid` takes an optional `date` (yyyy-MM-dd, not in the future; default
today). `autoCatTransferInsert` and `autoCatTransfer` already take the date;
the API route does too.

Also the pay: Budget Config's "Avg Paycheque" and frequency are Available to
Budget's (categoryID 1) `categoryBudget` and `timeOpID`. `update_envelope`
must be able to set those two on ID 1 (as the sidebar's PATCH does), and its
description says that this is how the pay is set.

### 3. `create_transactions`: many at once

One call per transaction would mean a hundred approval cards, and the chat
stops after 8 steps.

- Input: `summary`, `transactions` (1 to 100) of `{ date, amount, accountID,
  categoryID, vendorName?, memo?, pending? }`.
- `vendorName` matches an existing vendor case-insensitively (a deleted one is
  not matched); a missing one is created. Everything in one
  `transactionWrapper`: all or nothing, through `transactionFromBody` for
  each row.
- Returns `{ transactionIDs, newVendors }`; wrapped in `recorded` as one
  `transaction` create, so the whole import is one undo step ("Undo add 87
  transactions"). Vendors it created stay after an undo.
- The approval card's title is the summary plus what the input adds up to,
  computed in the browser, not taken from the model: "87 transactions,
  $3,240.00 in, $2,915.12 out, Oct 1 to Nov 17" (a pure, unit-tested function
  next to `toMuiMessages.js`).

### 4. CSV attachments

- `POST /api/assistant/attachments` also takes `text/csv` (and `text/plain`
  and `application/vnd.ms-excel`, which some systems send for `.csv`): valid
  UTF-8 with no NUL bytes, at most 200 KB; stored with media type `text/csv`.
- The model gets the newest 4 attachments, images or CSVs: a CSV as a text
  part ("Attached file <name>:" and the text), for every model, vision or
  not. Older ones are "[File attached earlier: <name>]".
- The panel's attach button shows for every model; it accepts CSV always and
  images when the model has vision. Only images are shrunk. A CSV in a
  message shows as a chip with its name (a click downloads it).
- PDFs are left out for now (Anthropic's models read them, OpenAI-compatible
  ones mostly don't); a screenshot of the pages works.

### 5. Docs

- README: under "The budget assistant", two lines: with a model connected,
  "Set up my budget" in the assistant does the first steps from a statement.
- `docs/user/guide.md`, "First steps": the same, with what to have ready (the
  statements since the start date, opening balances).
- AGENTS.md: the guide tool, the new tool and arguments, CSV attachments.

## Tests

- Unit: the card totals, the CSV text check and `withModelImages` with a CSV,
  the guide tool returns the file, `startingDate` validation.
- API (`specs/api.spec.js`, no inserts): refusals only (a future
  `startingDate`, a bad CSV, 101 transactions, a bad row in a batch).
- Page (`specs/interactions.spec.js`, `@assistant`): the mock answers "import
  2 transactions" with one `create_transactions` call; approve, check the
  card's totals, the rows on Transactions, and one undo removes both. "set up
  my budget" calls `read_setup_guide`. A CSV attached and sent shows its chip
  and the mock says "I see 1 file".

## Order and effort

Three pieces that touch different files, built in parallel, then merged:

| Piece | What | Effort |
|---|---|---|
| A | 1, 2, 3 (backend, tool, card totals) | medium |
| B | 4 (CSV) | medium |
| C | the guide file, the tool, prompt line, suggestion, MCP prompt, 5 | small |

Then the full suite, one minor bump (2.20.0), and a try with a real model on
dev using a real statement.
