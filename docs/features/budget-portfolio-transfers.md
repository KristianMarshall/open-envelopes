# Budget to Portfolio transfers

**Status: shipped in 2.23.0 (2026-11-22). How it works is in `AGENTS.md`, "Portfolio".**
Follows "Left to do" item 12 of [portfolio-tracker.md](../plans/portfolio-tracker.md).
The user chose to build it now, ahead of the Questrade statement milestone.

Goal: a contribution or withdrawal is entered once, as a budget transaction,
and appears as cash in the Portfolio.

## In short

- **An investment account can be funded by one envelope.** The user picks it
  once, in Settings > Accounts.
- **Every transaction in that envelope counts:** money spent from it is a
  deposit into the account, money back into it is a withdrawal.
- **Nothing is copied.** The Portfolio reads those transactions, so edits,
  splits, fills, deletes and undo need no new code, and the whole history links
  the moment the envelope is set.
- **About 2 days,** in three phases.

## What the code does today

- **Envelopes equal accounts only because Account Transfer rows net to zero**
  (`CategoryActivity`, `getDashboardTable`). So a funding envelope must be a
  real envelope: spending from it is what takes the money out of the budget.
- **Portfolio cash is the sum of `activityAmount`** in CAD (`recordCash`).
  Deposits and withdrawals touch nothing else, and cash may go negative.
- **Every Portfolio read goes through `readActivities`:** the snapshot, the
  Accounts panel, the value history, month-end Net Worth values and the sale
  check.
- **`deleteCategory` turns any foreign-key refusal into a soft delete,** after
  it may already have moved the balance. A linked envelope has to be refused
  before all of that.
- **Transaction writes** go through `createTransaction`, `updateTransaction`,
  `deleteTransaction`, `deleteTransactions` and `createTransactions`, from the
  route and the assistant's tools alike. The account code passes an outer
  `connection`, and so does `createTransactions`.
- **`syncLinked` locks each account while it writes,** so parallel runs wait
  for each other.

## Design

### Data

Migration `024-portfolioFundingEnvelope.sql` (and `setupDatabase.sql`, and
`schemaVersion` 25):

- `portfolioAccount.fundingCategoryID`: nullable `MEDIUMINT`, `UNIQUE`, foreign
  key to `category`.

So an account has at most one envelope and an envelope funds at most one
account. No transaction changes.

### Reading

`readActivities` also reads the transactions of funding envelopes (non-zero
amounts) and turns each into an activity with a new pure function,
`activityFromTransfer(transaction, accountID)` in `utils/portfolio.js`:

| Transaction | Portfolio shows |
| --- | --- |
| -500.00 (spent from the envelope) | Deposit, +500.00 |
| +300.00 (money back into the envelope) | Withdrawal, -300.00 |

Such a row has `activityID: null`, `transactionID`,
`gridRowID: "budget-<transactionID>"`, the transaction's date and memo, and null
trade fields. Both lists are merged by date, then ID. A null ID counts as 0 in
the existing comparators, so on one day transfers come before trades, and a
contribution funds a buy made that day.

### Rules

| Change | Result |
| --- | --- |
| Amount, date, memo of a transaction in the envelope | The Portfolio follows |
| Amount changes sign | Deposit becomes withdrawal, or the reverse |
| Moved into or out of the envelope | Joins or leaves the Portfolio |
| Split, fill, paste, bulk delete, undo, assistant, MCP | As for any transaction |
| Envelope transfers (budgeting money into the envelope) | Nothing: only transactions count |
| Envelope linked or unlinked | The account's cash history changes at once; no transaction changes |

**Refused with a 400:**

- Linking Available to Budget, Account Transfer, or a deleted envelope.
- Linking an envelope that already funds another account (say which).
- Deleting a funding envelope: "Investing funds TFSA. Unlink it in Settings >
  Accounts first." Checked first in `deleteCategory`.
- Deleting an investment account that has a funding envelope.

**Net Worth sync.** After a transaction write whose envelope, before or after
the change, is a funding envelope, `Transaction.queries.js` calls `syncLinked`
with the server's date and no source. It runs after the commit: a call with an
outer `connection` skips it, and `createTransactions` runs it once after its
own commit. A failed sync is logged and doesn't fail the budget save (opening
Net Worth runs one). Linking and unlinking sync too.

### What else sees it

- **Got Paid and envelope balances:** unchanged. A monthly budget on the
  envelope is funded as usual, and contributions spend it.
- **Money coming back** adds to the funding envelope. The user moves it to
  Available to Budget if they want to spend it.
- **Account Reports:** contributions stay expenses, and the page's envelope
  filter can leave them out.
- **Net Worth during the month:** an account's newest generated entry is the
  last completed month, so the current month reads low by what was contributed
  until it ends. This happens today when both sides are typed.
- **A pending transaction:** the Portfolio counts it at once, while Net Worth
  counts only the bank's cleared balance, so a month end crossed while pending
  reads high until it clears.

## Double counting

The one way to count money twice is a typed deposit for a contribution that is
also in the envelope. The link dialog shows how many typed deposits and
withdrawals the account has, so the user can delete those first. Nothing is
matched or removed automatically: a typed deposit can be real money that never
went through the budget, such as a starting balance.

## Screens

**Settings > Accounts.** A saved investment row gets a "Funding envelope"
action (grid and phone card), next to "Net Worth link".
`FundingEnvelopeDialog.jsx`, following `NetWorthLinkDialog.jsx`: pick an
envelope, and it shows what linking will do:

> 42 transactions, Mar 2023 to Nov 2026: $18,500.00 in, $600.00 out.
> TFSA already has 3 typed deposits ($1,500.00). Delete any that are also in
> this envelope, or they count twice.

Confirm links it. On a linked account the dialog shows the envelope and an
Unlink button, with a confirmation saying the account loses that cash history
and the budget doesn't change.

**Portfolio activity.** A budget row shows as Deposit or Withdrawal with a small
"Budget" chip. It is read-only with no checkbox, and its tooltip says to edit it
in Transactions. On a phone the card has the chip and a tap does nothing.

The grid keeps its own rows, so one effect applies the loader's budget rows to
it (a pure `budgetRowUpdates(gridRows, loaderRows)`: added, changed, removed).
Every SSE burst and undo revalidates that loader.

## API

Behind the `/api` session gate, with `asyncHandler`, `parseId` and `localToday`:

- `GET /api/portfolio/accounts/:id/funding/preview?categoryID=`: counts, date
  range, totals in and out, and the account's typed deposits and withdrawals.
- `PUT /api/portfolio/accounts/:id/funding` `{ categoryID, today }`: links, in
  one `transactionWrapper` that locks the account.
- `DELETE /api/portfolio/accounts/:id/funding` `{ today }`: unlinks.

## Assistant and MCP

- Transaction tools work as they do; a change in a funding envelope changes the
  Portfolio because it is the same row.
- `list_envelopes` adds `fundsInvestmentAccount` (the account's name), and the
  system prompt says what that means.
- No tool links an envelope in this version.
- `Assistant/guides/first-time-setup.md` says to import "transfers between their
  own accounts in Account Transfer". For a brokerage that makes a one-sided row,
  so the guide must say to use an envelope. This closes the entry in
  `KNOWN_ISSUES.md`.

## Tests

- **Unit, backend:** `activityFromTransfer` (signs, type, memo), a ledger mixing
  transfers and trades (a transfer funds a buy, null IDs sort).
- **Unit, frontend:** `budgetRowUpdates`, the dialog's summary text.
- **API (`api.spec.js`), refusals only:** a built-in envelope, an unknown
  envelope or account, an envelope that funds another account.
- **Page (`interactions.spec.js`, `@portfolio`):**
  - linking an envelope shows its history as cash;
  - a new transaction, an edit, a move out of the envelope and an undo follow;
  - a funding envelope can't be deleted;
  - a month-end Net Worth entry updates;
  - unlinking removes the cash and leaves the budget alone;
  - a phone test on the cover size.

  The last test removes what it added. `seed.sql` isn't changed, so existing
  balances and baselines stay. Add `responsive-screens` shots of the dialog on
  cover, inner and desktop.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Migration, `activityFromTransfer`, `readActivities`, funding routes, refusals, Net Worth sync, unit and API tests | Opus | 1 day |
| 2 | Funding dialog, the activity grid's budget rows, cards | Sonnet | 0.5 day |
| 3 | Assistant and setup guide, e2e, `AGENTS.md`, status board | Orchestrator | 0.5 day |

**About 2 days.** Phase 2 starts once phase 1 is merged into this branch.

## Out of scope

- More than one envelope per account, or one envelope for several accounts.
- A start date on the link: rows that aren't contributions are moved to another
  envelope.
- Separate bank and broker dates.
- Transfers between two investment accounts.
- Linking an envelope from the assistant or MCP.
- USD cash, or transfers in USD.
- A live current-month value in Net Worth.

## Answers (the user, 2026-11-22)

1. **A contribution comes out of a real envelope.**
2. **Today's contributions** are one transaction in a normal envelope, counted
   as spending, so the budget needs no cleanup.
3. **One date per transfer** is enough.
4. **Link an envelope to the account,** and spending from it is a deposit. This
   replaced a transfer dialog, an Investment column and a bulk link feature,
   since nobody else has history to link.
5. **Contributions stay expenses** in Account Reports, with the page's envelope
   filter to leave them out.
