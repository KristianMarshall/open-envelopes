# Budget to Portfolio transfers

**Status: plan, not built.** Every question is answered (2026-11-22). Waiting for a go. Follows
"Left to do" item 12 of [portfolio-tracker.md](portfolio-tracker.md), which
says to build this after the Questrade statement milestone (Agreed 7).

Goal: a contribution or withdrawal is entered once and appears on both sides:
as a transaction in the budget and as cash in the Portfolio.

## In short

- **One row.** A transfer is an ordinary budget transaction with one new
  nullable column, `transaction.portfolioAccountID`. The Portfolio reads those
  transactions as deposits and withdrawals. There is no second row to keep in
  step.
- **It must come out of a real envelope,** not Account Transfer. The Portfolio
  is outside the budget, so from the budget's side the money has left.
- **Existing rows are left alone.** The one danger is making a transfer for
  money already typed as a deposit, so the dialog looks for that deposit and
  offers to replace it.
- **Past contributions are linked in bulk,** so the Portfolio's cash history
  comes from the budget with nothing typed.
- **About 4.5 days,** in four phases.

## What the code does today

These facts decide the design.

- **Envelopes equal accounts only because Account Transfer rows net to zero.**
  Every balance view and procedure leaves out `categoryID = 2`
  (`CategoryActivity` in `db/createViews.sql`, `getDashboardTable` in
  `db/createProcs.sql`), while account balances count every transaction. A
  transfer between two budget accounts is a pair, -500 and +500, both in
  Account Transfer (`tests/fixtures/seed.sql`). A row with no partner makes the
  envelopes add up to more than the accounts hold, and nothing warns about it.
- **Portfolio cash is the sum of `activityAmount`** in CAD (`recordCash` in
  `utils/portfolio.js`). Deposits and withdrawals touch nothing else.
- **The ledger has one hard rule:** a sale can't exceed the shares held
  (`applySell`). Cash may go negative, so a withdrawal can't break the ledger.
- **Every Portfolio read goes through `readActivities`**
  (`Portfolio.queries.js`): the page's snapshot, the Accounts panel, the value
  history, the month-end Net Worth values and the sale check.
- **Net Worth** adds each budget account's cleared balance
  (`getNetWorthReport`) to each item's latest entry. A linked investment
  account writes one generated entry per *completed* month
  (`monthEndValues`).
- **Undo restores a row by POSTing it under its old ID,** from a snapshot of
  that one row (`Undo/undoResources.js`).
- **SSE skips the tab that made the change** (`sendEvent`). That tab refreshes
  itself by revalidating.

## Design

### Options

| | **A. One row (recommended)** | B. Two rows with a link | C. Pair in Account Transfer |
| --- | --- | --- | --- |
| Stored as | The transaction, with `portfolioAccountID` | A transaction and a `portfolioActivity`, joined by a unique foreign key | Two transactions, the second in a budget account that mirrors the investment account |
| Can the sides disagree? | No | Yes, if any write path misses the partner | Yes |
| Write paths to change | None for amount, date or delete | Routes, bulk delete, fill and paste, split, undo, the four transaction tools | None |
| Undo | Existing steps work | New step kind holding both rows, for every action | Existing |
| SSE to the same tab | Revalidation is enough | Partner's event needs a new source rule | Existing |
| Separate bank and broker dates | No (see open question 3) | Yes | Yes |
| Portfolio grid | A second, read-only kind of row | Unchanged | Unchanged |
| Budget correct? | Yes | Yes | **No: the money stays in the envelopes** |

**A is the recommendation.** Its costs are one date per transfer and a
read-only row in the activity grid. B pays for a second date with sync code on
every write path, which is the code most likely to go wrong silently. C is the
double count this plan exists to avoid.

### Data

Migration `024-transactionPortfolioAccount.sql` (or the next free number, since
other branches are open):

- Add `transaction.portfolioAccountID`, a nullable `MEDIUMINT` with a foreign
  key to `portfolioAccount`. Existing rows stay `NULL`, so nothing changes for
  them.
- Do the same in `setupDatabase.sql`. There the foreign key is an `ALTER TABLE`
  after `portfolioAccount` is created, since `transaction` is created first.
- Bump `schemaVersion` in `db.js`.

**The transaction owns everything:** date, amount, envelope, budget account,
vendor, memo and pending. The sign is the opposite of the Portfolio's:

| Transaction | Portfolio shows |
| --- | --- |
| -500.00 (money leaves the budget) | Deposit, +500.00 |
| +300.00 (money comes back) | Withdrawal, -300.00 |

**Reading it.** `readActivities` also reads the transactions with a
`portfolioAccountID`, turns each into an activity with a new pure function
`activityFromTransfer(transaction)` in `utils/portfolio.js`, and returns both
sorted by date, then ID. Such a row has `activityID: null`, `transactionID`,
`gridRowID: "budget-<transactionID>"`, and null trade fields. A null ID counts
as 0 in the existing comparators, so on one day transfers come before trades.
The snapshot, Accounts panel, value history, day change and Net Worth then work
unchanged.

### Consistency

| Change (any screen, the assistant, MCP) | Result |
| --- | --- |
| Amount, date, memo | The Portfolio follows: it is the same row |
| Amount changes sign | Deposit becomes withdrawal, or the reverse |
| Envelope, budget account, vendor | Budget only; Account Transfer is refused |
| Investment account (in the dialog) | The cash moves; both accounts' Net Worth entries update |
| Investment account cleared (in the dialog) | Stays in the budget, leaves the Portfolio |
| Split | Both halves stay transfers. `splitTransactionRow` lists its fields, so `portfolioAccountID` must be added there |
| Fill, paste, bulk delete | As for any transaction |
| Delete, from either side | Gone from both |
| Undo or redo | One ordinary step |

**Refused with a 400,** checked in `createTransaction` and `updateTransaction`
so that every caller gets the rule. An update reads the stored row with
`FOR UPDATE` in one `transactionWrapper`, because a PATCH can be partial.

- A transfer in Account Transfer: "A transfer to an investment account needs an
  envelope."
- A transfer of 0.
- An investment account that doesn't exist or is deleted, when it is being set
  or changed. A row already pointing at a deleted account can still be edited.
  Undoing the delete of a transfer whose account was deleted since is refused,
  and the undo history says so.

A withdrawal larger than the cash is allowed, as a typed one is today.
Transfers are limited to 999,999.99 by `transactionAmt`.

**Net Worth sync.** After a write that touches a transfer (before or after the
change), `Transaction.queries.js` calls `syncLinked` with the server's date,
as `PUT /portfolio/price` does, and no source, as `/portfolio/refresh` does, so
every tab gets the events. It runs after the commit. A failed sync is logged
and doesn't fail the budget save; the next sync catches up (opening Net Worth
runs one). Calls with an outer `connection` (the account code's start and end
transactions) are never transfers and skip it.

## Double counting

Start of November:

- Chequing **3,000**, in Net Worth
- Envelopes **3,000**: Available to Budget 1,000, Groceries 1,500, Investing 500
- TFSA **10,000** in holdings, no cash, linked to a Net Worth item
- Net Worth **13,000**

On Nov 15, $500 goes to the TFSA. Prices don't move.

| How it is recorded | Chequing | Envelopes | TFSA | Net Worth Nov 30 | Verdict |
| --- | ---: | ---: | ---: | ---: | --- |
| **This plan:** -500 in Investing, linked | 2,500 | 2,500 | 10,500 | **13,000** | Correct |
| One-sided row in Account Transfer | 2,500 | **3,000** | 10,500 | 13,000 | $500 of envelope money that no account holds |
| Linked, and the typed deposit is still there | 2,500 | 2,500 | **11,000** | **13,500** | Counted twice in the Portfolio |
| Pair to a mirror budget account in Net Worth, plus a typed deposit | 2,500 + 500 | 3,000 | 10,500 | **13,500** | Counted in the mirror and the Portfolio |

The second row is the trap: Net Worth looks right, so only the envelopes are
wrong. That is why Account Transfer is refused. The third is why the dialog
looks for an existing deposit. The fourth can only be checked by the user (open
question 2).

Then on Dec 3, $300 comes back, into Available to Budget:

| Chequing | Envelopes | TFSA | Net Worth |
| ---: | ---: | --- | ---: |
| 2,800 | 2,800 (Available to Budget 1,300) | 10,200 (200 cash) | **13,000** |

What else sees a transfer:

- **Envelopes and Available to Budget:** a contribution spends from its
  envelope. A withdrawal adds to the envelope picked, by default Available to
  Budget, like income.
- **Got Paid:** unaffected. It counts envelope transfers, not transactions, so
  a monthly budget on Investing is funded as usual.
- **Account Reports:** a contribution counts as an expense and a withdrawal as
  income, as an envelope transaction does today. The page's envelope filter
  can leave Investing out (open question 5).
- **Account balances:** correct.
- **Net Worth during the month:** the chart shows 2,500 + 10,000 = **12,500**
  until the month ends, because the TFSA's newest generated entry is October's.
  This happens today when both sides are typed and isn't changed here, but
  transfers will make it more visible.
- **A pending transfer:** the Portfolio counts it at once, while Net Worth
  counts only the bank's cleared balance. If it is still pending across a month
  end, that month reads $500 high until it clears, then corrects itself.

## Screens

The same **transfer dialog** (`Components/InvestmentTransferDialog.jsx`) is
used on both pages. Fields: direction (Into / Out of investments), date, a
positive amount, budget account, investment account, envelope (required;
a withdrawal starts on Available to Budget) and memo. It is built on
`RowEditDialog`, which gets a `fullScreen` prop: true on phones, a normal
dialog on desktop and the inner screen. It fetches the accounts and envelopes
when it opens.

When the amount, date and account match a typed deposit, it shows:

> TFSA already has a $500.00 deposit on Nov 14. **Replace it with this
> transfer** / Keep both

Neither is preselected, and Save waits for a choice: two real $500
contributions a week apart look the same as one entered twice.

**Desktop and inner screen**

- *Transactions:* a toolbar button "Investment transfer" (only once an
  investment account exists, from `hasInvestments`) opens the dialog. A row
  action "Make investment transfer" opens it for an existing transaction. A
  read-only **Investment** column shows the account, and is visible only while
  a row has a value. Transfers otherwise edit inline like any row.
- *Portfolio:* the activity toolbar gets "Add transfer", with the page's
  account selected. A transfer shows as Deposit or Withdrawal with a small
  "Budget" chip. Its cells are read-only and it has no checkbox. Its row
  actions are Edit transfer and Delete.

**Phone (cover screen)**

- *Transactions:* the same toolbar button as an icon. The card's details add
  "to TFSA" or "from TFSA". `TransactionEditDialog` gets a "Make investment
  transfer" button; tapping a transfer opens the transfer dialog.
- *Portfolio:* the card has the "Budget" chip; tapping it opens the transfer
  dialog. Add activity stays as it is, beside "Add transfer".

After a save, both the Accounts panel's budget account and its investment
account change.

## Existing data

**Nothing is migrated or matched automatically.** A hand-typed deposit and its
hand-typed budget transaction are already counted once on each side, so they
are correct as they are and stay independent.

A pair is joined only when the user makes the transaction a transfer and picks
Replace:

- `GET /api/portfolio/transfers/matches?portfolioAccountID=&amount=&date=`
  lists typed deposits and withdrawals in that account with the exact opposite
  amount, within 7 days.
- `POST /api/portfolio/transfers/replace` takes the transaction's fields and
  `replaceActivityID`. In one `transactionWrapper` it locks the accounts, checks
  the activity again (same account, a deposit or withdrawal, the exact amount),
  saves the transaction with its link and deletes the activity. The Net Worth
  sync follows.
- The transaction's date becomes the cash date. If that crosses a month end,
  that month's Portfolio value moves, so the dialog shows both dates. The typed
  deposit's memo and settlement date go with it; undo brings them back.

A row that sits in Account Transfer today opens with an empty envelope, and
choosing one is what corrects the budget. That lowers the chosen envelope,
which is right: it was holding money that had already left.

### Linking past contributions

On Transactions (desktop and inner screen, where rows can be ticked): filter to
the envelope, tick the rows, and a toolbar action **Link to investment account**
opens a dialog with the account and a summary of what will happen:

> 42 transactions, Mar 2023 to Nov 2026: 40 into TFSA ($18,500.00), 2 out of it
> ($600.00). Net Worth entries for those months will update.

- **The user picks the rows,** since an envelope can hold contributions to more
  than one account (link each account's rows in turn) and other spending.
- **A positive row becomes a withdrawal,** so the summary counts them apart.
- **A row with a matching typed deposit is left out and listed,** to link one at
  a time with the Replace choice. This is what stops a double count.
- **Budget numbers don't change:** only `portfolioAccountID` is set.
- `POST /api/portfolio/transfers/link` takes `{ ids, portfolioAccountID, today }`
  (`parseIdList`) and is all or nothing, in one `transactionWrapper`: it locks
  the rows and refuses Account Transfer, a zero amount, a row already linked,
  and a deleted account. One `syncLinked` follows.
- **Undo is one step** (`history.recordSaveMany`, as a fill or paste is), and
  puts every row back.

**What the result means.** Linked history is the cash that went in. The
account's cash only matches the broker once its buys, sales and dividends are
entered too; until then the contributions all show as cash. A difference from
the statement after that points at a contribution or trade that is missing.

## Currency

The budget and Portfolio cash are both CAD, so a transfer is one CAD amount
with no rate. USD enters only when a trade converts that cash, at the trade's
own rate as today. There is no USD cash (Agreed 2), so money moved in USD from
a bank is entered at the CAD amount it became.

## Undo, SSE, assistant and MCP

**Undo.** A transfer is a `transaction` row, so edits, creates, deletes and
bulk steps use the existing kinds, and the POST that restores a row carries
`portfolioAccountID` once it is in the column map.

- From the Portfolio page, where no transaction grid is open, the dialog records
  with `push({ resource: "transaction", ... })`, as the Dashboard's "Move money
  here" does.
- There is one new kind, `replaceDeposit` in `resources/transaction.js`. Undo
  restores the activity by its old ID and puts the transaction back; redo calls
  the replace route again. It is all or nothing, like `split`, and `touches`
  names both rows.

**SSE.** The existing `transaction` events keep the Transactions grid current.
The activity grid keeps its own rows, so one effect updates only its budget rows
whenever the loader's `activities` change (a pure `budgetRowUpdates(gridRows,
loaderRows)`). Every SSE burst and undo revalidates that loader. Being
read-only, those rows have no edit to overwrite, and a stale revalidation is
corrected by the next.

**Assistant and MCP** (one tool registry):

- `update_transaction` and `delete_transaction` work on a transfer and change
  the Portfolio, because it is the same row. Their approval, undo and the
  Account Transfer refusal come with them.
- `find_transactions` adds `investmentAccount` (the name), and the two tools'
  descriptions say a change to such a row also changes the Portfolio.
- No tool sets `portfolioAccountID` in this version: `toBody` doesn't pass it,
  and there are no Portfolio tools yet.
- `Assistant/guides/first-time-setup.md` says to import "transfers between
  their own accounts in Account Transfer". For a transfer to a brokerage that
  makes the one-sided row above, so the guide must say to use an envelope.

## Security and validation

- `portfolioAccountID` goes in the `transaction` column map as `nullable(id)`
  and is checked against live accounts. Other fields still go through
  `transactionFromBody`.
- The two new routes are behind the `/api` session gate, use `asyncHandler`
  and validate every parameter (`parseId`, `parseISODate`, `amount`). The
  replace route also takes `today` through `localToday`.
- The replace route trusts nothing from the page about the deposit it removes.
- The app has one shared budget, so no per-user scoping is needed.

## Tests

- **Unit, backend:** `activityFromTransfer` (signs, type, memo), a ledger mixing
  transfers and trades (a transfer funds a buy, null IDs sort), and the refusal
  rule.
- **Unit, frontend:** direction and sign in the dialog, `budgetRowUpdates`, the
  card text.
- **API (`api.spec.js`):** refusals only, before any insert: Account Transfer,
  zero, unknown account, and a replace whose amount or account doesn't match.
- **Page (`interactions.spec.js`, `@portfolio` and `@transactions`):**
  - a transfer from Transactions shows as cash in the Portfolio;
  - an inline amount edit follows, and undo and redo work from either page;
  - a split keeps both halves;
  - Account Transfer is refused;
  - a typed deposit is replaced and undone;
  - rows are linked in bulk, a row with a matching deposit is left out, and
    one undo puts them all back;
  - a delete from the Portfolio removes the transaction;
  - a month-end Net Worth entry updates;
  - a phone test on the cover size.

  The last test removes what it added. `seed.sql` isn't changed, so the existing
  balances and baselines stay. Add `responsive-screens` shots of the dialog on
  cover, inner and desktop.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Migration, column map, refusals, `activityFromTransfer`, `readActivities`, Net Worth sync, unit and API tests | Opus | 1 day |
| 2 | Matches, replace and bulk link routes, their tests | Opus (same agent) | 1 day |
| 3 | Transfer dialog, bulk link dialog, Transactions column, action and split, activity grid's budget rows, cards, `replaceDeposit` undo | Sonnet | 2 days |
| 4 | Assistant descriptions and setup guide, e2e, `AGENTS.md`, status board | Orchestrator | 0.5 day |

**About 4.5 days.** Phase 3 starts once phases 1 and 2 are merged.

## Out of scope

- Separate bank and broker dates for one transfer (open question 3).
- Linking past rows on a phone (one at a time works there).
- Transfers between two investment accounts.
- Creating transfers from the assistant or MCP, and any other Portfolio tools.
- USD cash, or transfers in USD.
- Recurring transfers.
- A live current-month value in Net Worth.

## Answers (the user, 2026-11-22)

1. **A contribution comes out of a real envelope.** Yes.
2. **Today's contributions** are one transaction in a normal envelope, counted
   as spending. So the budget is already right and needs no cleanup, and no
   Account Transfer rows or mirror account have to be fixed.
3. **One date per transfer** is enough.
5. **Contributions stay expenses** in Account Reports, with the page's envelope
   filter to leave them out.

4. **Past contributions are linked in bulk.** The prod budget has a lot of
   them in an envelope, and they become the Portfolio's cash history. See
   "Linking past contributions".
