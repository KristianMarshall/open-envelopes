# Import transactions from a CSV file

**Status: shipped (22 Dec 2026). How it works now: [the area guide](../code/csv-import.md). Moving from YNAB is a second version, not started.**

## Recommendation

Build an **Import CSV** button on the Transactions page that reads **one bank
file into one account**. The first file from a bank asks which account it is
for. After that the app knows the file: drop it on the page, look at one
screen, press Add. Undo is one step. Most of it runs in the browser on helpers
the app already has. It takes one small migration and one small dependency
(Papa Parse).

Bringing in a whole budget from YNAB (several accounts, their categories as
envelopes) comes second, on top of the same screen.

The hard part isn't reading the file. It is that **older transactions must
not change today's balances**: see "Old transactions" below.

## Who it is for

Someone who sets up without the assistant: they have added their accounts
with today's balance, their pay and their envelopes, pressed Got Paid, and
the checklist now says "Add your transactions". Today that means typing them.
The same screen serves them each month afterwards.

## What people would bring

| File | What it looks like | What it means for us |
| --- | --- | --- |
| **TD** | No header row; date, description, out, in, balance. Several TD cards offer no CSV at all [1] | The first row can be data; columns are matched by looking at sample values |
| **RBC** | Date, Description 1, Description 2, CAD$, USD$, with account type and cheque number columns; up to 6 months a download [2][3] | Two description columns; a second file for older months |
| **Scotiabank, CIBC** | Separate out and in columns [2][3] | Two amount columns |
| **BMO** | One signed amount, withdrawals negative [3] | One amount column |
| **YNAB** | A register file and a plan file. The register has Account, Flag, Date, Payee, Category Group/Category, Category Group, Category, Memo, Outflow, Inflow, Cleared, for every account at once. It is a TSV for currencies with a decimal comma [4][5] | Transfers have the payee "Transfer : Savings" and no category; each part of a split is its own row, with "Split (1/2)" in the memo [5] |
| **Monarch** | One signed amount, negative is money out; Date, Merchant, Category, Account, Original Statement, Notes, Tags [6] | Column names we can match |
| **Goodbudget** | Its export's columns couldn't be confirmed | Matched by hand like any other file |

The bank rows are second-hand (guides by other tools, which disagree on
details such as BMO's balance column). So there are **no presets per bank**:
the app guesses from the column names and values, and shows its guess. Real
files are needed for testing before this ships.

How others handle the same things: YNAB and Actual let you match columns and
flip the sign, and both match an imported row to one already there by amount
and a nearby date (YNAB within ten days) [7][8]. Monarch's import can't be
undone [9].

## The screens

The aim (Kristian, 22 Dec 2026): as effortless as it can be, above all for
someone who imports from the same bank often. So the app asks only what it
can't work out, and never the same thing twice.

| | First file from a bank | Every file after that |
| --- | --- | --- |
| Give it the file | Drop it on the Transactions page, or **Import CSV** | The same |
| Which account | One tap | Remembered |
| Columns, date format | Guessed; fixed only if wrong | Remembered |
| Envelopes | One tap for each place the app can't guess | One tap for each new place |
| Is it right? | Checked against the file's balance column | The same |

The checklist's "Add your transactions" step opens it too. The file is read in
the browser and never stored. UTF-8, else Windows-1252 (accents in older bank
files). Comma, semicolon or tab.

### Which account (first time only)

Shows three transactions as the app read them, then the accounts as big
buttons. A tap goes on. If the three look wrong, **Fix the columns** opens.

### Remembering a bank's file

No profiles to name, choose or keep up. When an import goes through, the app
remembers what the file looked like (its column names or, without a header
row, the number and kinds of its columns) with the account, the columns, the
date format and the swap of money in and out. It is kept with the budget, so
it works on every device and for everyone in the household.

- **Two accounts with the same file format** (chequing and savings at one
  bank): the app picks the account that already has some of the file's
  transactions, or whose balance is the file's opening balance. If neither
  tells, it asks for the account and nothing else.
- **The wrong account:** its name is in the screen's title, and is a menu.
- **The bank changes its file:** it counts as a new file, so it is guessed
  and asked once more.
- **Fixing the columns** or the account replaces what was remembered.
- Deleting the account forgets its files.

### Fix the columns (only when a guess is wrong)

The file's first rows, with a field above each column:

- **Date**, and how it is written. When both month-first and day-first would
  work for every row of a new file, the app opens this screen by itself.
- **Amount**, or **Money out** and **Money in**. A switch swaps in and out,
  for cards that list purchases as positive.
- **Description** goes in the memo. It can take several columns.
- **Balance**, used only to check the result.
- **Vendor** makes or matches a vendor. Guessed only for a column named
  Payee, Merchant or Vendor. A bank's "TIM HORTONS #1234 TORONTO" stays in
  the memo, so the vendor list doesn't fill with those.
- **Envelope**, matched by name.
- Ignore (cheque numbers, currency).

A date or amount that can't be read is listed with its line number. Amounts
with a decimal comma are refused with a message, not guessed at. Rows with a
zero amount are left out.

### Check and add

One screen that every import ends on. Nothing is saved until
**Add 14 transactions**. From the top:

1. **What the account will be.** With a balance column the app compares by
   itself: "Matches your bank's file", or "$85.00 less than in your bank's
   file". Without one it asks the user to compare.
2. **Places without an envelope**, the most frequent first. Each has the three
   most used envelopes as buttons and the others under More. After the first
   four, the rest are one line, which opens or takes one choice for all.
3. **"Did you already type these?"**, only for possible duplicates.
4. What was left out or is history, in a line each.
5. **See every transaction**: the whole list, to change an envelope or leave
   a row out.

**Envelopes** are filled in this order:

1. the file's envelope column, when it has one;
2. the envelope of the newest past transaction with the same vendor, or the
   same description once digits and punctuation are taken out;
3. money in goes to Available to Budget;
4. an envelope whose name is in the description ("NORTHWIND INTERNET"), or a
   short built-in list of common words (coffee, restaurant, pharmacy, gas)
   matched to the names of the user's envelopes. This is what helps on the
   very first file, when there is nothing to learn from.

Past transactions are the memory, so there are no rules to store or manage.
How many places the word list gets right is a guess until real files are
tried; the mock's 20 of 31 is made up.

**Pending.** A pending transaction that the file has too went through, so the
import takes its pending mark off (undo puts it back). Without that the result
couldn't match the bank's balance, which has it.

**Duplicates.** A row is compared with the account's transactions of the
same amount, and each existing transaction can match only one row:

- same date: already here, and left out. Downloading the last 90 days every
  month is fine;
- within 5 days: asked, with the transaction it matched, and left out unless
  the user says no. A purchase typed on Friday often posts on Monday. One
  that came from an earlier import with the same description isn't asked
  about: two coffees in a week are two coffees.

Two equal coffees on one day are both kept when the budget has neither, and
one is kept when it has one. Rows of the same file are never compared with
each other.

## Old transactions

**The problem.** The checklist has people enter today's balance. Import
three months on top of it and the account counts that money twice. And all of
that spending comes out of envelopes that were only filled today, so every
one goes red. The assistant avoids both by asking for the opening balance and
running Got Paid for each past payday; that is a lot to ask of someone doing
it by hand.

**The rule** (Kristian, 22 Dec 2026: it should fix itself). An account
remembers **the day its balance was entered**. A transaction dated before that
day is history, however it gets in, and the starting balance is corrected by
the same amount the other way, so the account's balance stays as it was. Its
starting balance is dated back to the oldest transaction. Nothing is asked;
the last screen says what will happen ("128 are from before Dec 1...").
Transactions from that day on count as usual.

**On import** each envelope's history is also covered: one transfer a month
from Available to Budget, dated in that month, with the memo "Imported
history". They are ordinary transfers, not Extra, so Got Paid counts them
towards the current month. Reports and past months then show real spending,
and today's account and envelope balances stay as they were.

**Typed by hand.** Before, nothing stopped this from counting twice: adding a
transaction only inserted it (`createTransaction`), and an account's balance is
the sum of all its transactions (the `AccountBalance` view), whatever their
dates. So a $50 purchase from before the balance was entered takes $50 off an
account that already had it taken off. The same rule applies to adding,
changing, deleting and splitting one (Kristian: yes, 22 Dec 2026), with a message ("Chequing's starting
balance went up by $50.00"). The one difference: no covering transfer. The
$50 leaves its envelope and comes back to Available to Budget, to be moved by
hand if wanted. A hidden transfer behind a single typed row would surprise.

The assistant gets it too, since it uses the same functions. Its first-time
setup isn't affected: it dates the opening balance on the first day of the
statement, so nothing is older.

**Where the day is kept:** a new nullable date on `account`
(`accountBalanceDate`), filled by a migration from each account's starting
transaction and set when a starting balance is entered. The starting
transaction's own date can't be used, since it moves back. With the day kept,
a second file of history needs nothing from the user either. An account with
no starting balance has no such day, so its transactions simply add up; the
import asks an empty account for its balance today.

**One day is unclear:** a transaction from the very day the balance was
entered may or may not be in it. It counts as new, and the check
against the bank's balance is how a double is noticed.

Checked with a throwaway script over 20,000 random budgets (an import's
balances and covering transfers). **One exception:** a transfer between two of
the user's accounts moves Available to Budget until the other account's file
is imported too. The screen says by how much.

**Cards.** A card that was owed money on the first day gets a starting
balance below zero. Import may do this; typing one in Settings stays refused
(decision 3).

## Undo

One step: "Undo import 142 transactions". It removes the transactions and
the covering transfers and puts the starting balance back, in one database
transaction. Vendors the import added stay, as with the assistant.

The app's undo history is lost on a reload. After that, a wrong import is
cleaned up by selecting the rows and **Delete selected**, and by correcting
the starting balance and the transfers by hand. A lasting "undo this import"
would need a table of imports; left out until someone needs it.

## How it is built

**Browser** (`eb-frontend/src/Pages/Transactions/Import/`), loaded only when
the dialog opens or a file is dragged over the page:

- `readCsv.js`: decoding, Papa Parse, finding the header row.
- `guessColumns.js`: the fields and the date format.
- `knownFile.js`: what a file looks like, and which remembered one it is.
- `toRows.js`: rows from the chosen columns, with the errors.
- `findDuplicates.js` and `suggestEnvelopes.js`: from
  `GET /api/transaction`, read fresh when the last screen opens.
- `ImportDialog.jsx` and one component per screen. The full list is rows of
  two lines, so the same screen works on the phone.

All but the components are pure and unit-tested. Amounts go through
`formatMoney` and `MoneyCell`, for privacy mode.

**Server:** `POST /api/transaction/import` with
`{ accountID, balance?, file, rows }`, where `file` is what to remember and a row has a date, amount,
envelope, and optionally a vendor name and memo.

- **The history rule** is one function in `StartingBalance.queries.js`, called by the
  import and by adding, changing and deleting a transaction, inside the same
  database transaction. Undo works by the same calls, so it reverses itself.
- One `transactionWrapper`: the transactions (`createTransactions`' code,
  taking the connection), then the starting balance, then the transfers. All
  or nothing. The server works out the last two, so the money rule lives in
  one tested place.
- **Remembered files** are a small table (`importFile`: what it looks like, the
  account, the choices as JSON), read with `GET /api/transaction/import` and
  written by the import. It holds column names and choices, never the file's
  rows. It goes in the backup and the reset like the other tables.
- At most **500 rows**, the limit of deleting several at once, so undo is one
  request. A longer file is refused with the advice to export fewer months.
  The assistant's own limit stays 100.
- The JSON body limit is 100 KB today; this route gets 1 MB, applied after
  sign-in as the assistant's chat does.
- Answers what undo needs. `DELETE /api/transaction/import` takes that back;
  redo posts the same rows under their old IDs, which the API already accepts.

**Undo:** an `import` kind on the `transaction` resource, as `split` and
`starter` are kinds of theirs. The open grid gets the new rows through
`showAddedRows`. The remembered file stays, so a second try is as quick.

**Papa Parse:** MIT, no dependencies of its own, 5.7.2 today. Quoted commas,
line breaks inside quotes and guessing the separator are easy to get subtly
wrong, and `AGENTS.md` prefers the usual library to our own.

## Tests

- **Unit, browser:** made-up files in each shape above (no header, two
  amounts, two descriptions, YNAB, Windows-1252, quoted commas, decimal
  comma), ambiguous dates, duplicates (two equal coffees, the 5-day window),
  envelope suggestions, knowing a file again (same header, no header, two
  accounts with one format, a changed header), the balance check.
- **Unit, server:** the starting balance and covering transfers, with a fake
  `db/db.js`: rows before, on and after the day, a refund, both sides of a
  transfer; the same by hand: add, change the date across the day, delete,
  undo.
- **API:** refusals only (501 rows, a bad row, an unknown account), no
  inserts.
- **Page:** a file imported, balances unchanged for history, one undo; a second
  file from the same bank going straight to the last screen; screenshots on
  the cover screen, the inner screen and desktop.
- **By hand:** real files from real banks. They hold account numbers and
  spending, so they never go in the repository.

## Left out of the first version

- **Sharing a file from the bank's app** straight to this one on Android. A
  good next step for the store app.
- **A list of remembered files** in Settings. Each is replaced from the import
  itself.
- **OFX, QFX, QIF, Excel and PDF**, bank sync, other currencies, and
  broker files for the Portfolio.
- **Rules** ("always put this in Groceries"): past transactions do the job.

## Second version: moving from YNAB

- An **Account** column: the whole register at once, each account matched to
  one here or added.
- **Add missing envelopes** from the file's categories, in their groups, at
  $0.
- "Transfer : ..." rows go to Account Transfer by themselves. With every
  account in one file, both sides are there.
- Not YNAB's plan file (its monthly assigned amounts). The covering
  transfers stand in for it, and the user fills the envelopes from Available
  to Budget.

This is what the marketing plan's "Moving from YNAB" page waits for.

## Size

| Phase | What | Size |
| --- | --- | --- |
| 1 | Reading files, columns, knowing a file again, duplicates, suggestions (pure code and tests) | medium to large |
| 2 | The history rule (migration, also by hand), remembered files, the import and undo routes | medium to large |
| 3 | The screens, dropping a file, undo step, checklist button | medium |
| 4 | Page tests, screenshots, user guide and its copy for the assistant, area guide | small |

Roughly 2,200 lines, about a third of them tests (a guess from similar
features). An agent needs about two and a half hours for all four, half an hour of it the
full test suite. The rest is Kristian's: trying it with real bank files, which
is what will find the surprises. The YNAB version is about half as much again.

One minor version, with a migration that only adds a column and a table.

## Decisions

Kristian, 22 Dec 2026:

1. **Bank files first, YNAB second.** Yes.
2. **Old transactions leave today's balances alone.** Yes, and by themselves:
   the starting balance is corrected as they are added.
3. **An import may give a card a starting balance below zero.** Yes; typing one
   stays refused.
4. **Papa Parse.** Yes.
5. **Mock screens before any building.** Made: a clickable canvas in the
   claude.ai project ("CSV import mock screens"). The first ones looked
   "pretty good"; the wish was for a repeat import to reuse the settings and
   for the best experience possible. The second ones do that.

Open:

- **The screens**, and whether to build.
- **The same rule for transactions typed by hand?** Recommended: yes, as
  above, in the same change.

Useful to have: a CSV from each bank and card Kristian uses, tried on their
own machine and never committed.

## Sources

Read 21 Dec 2026.

1. TD: [beancount.io](https://beancount.io/tools/csv-to-beancount/td-canada-trust) (second-hand)
2. Canadian banks: [OwnFi](https://www.ownfiapp.com/guides/canada.html) (second-hand)
3. Canadian banks: [ExpenseFlow](https://www.expenseflow.ca/blog/how-to-export-bank-transactions-canada) (second-hand)
4. YNAB's export: [YNAB](https://support.ynab.com/en_us/how-to-export-plan-data-Sy_CouWA9)
5. The register's columns, splits and transfers: [parse-ynab-export](https://www.npmjs.com/package/parse-ynab-export) (second-hand; YNAB's page doesn't list them)
6. Monarch's export: [beancount.io](https://beancount.io/tools/csv-to-beancount/monarch) (second-hand)
7. YNAB's import: [YNAB](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo)
8. Actual's import: [Actual Budget](https://actualbudget.org/docs/transactions/importing)
9. Monarch's import: [Monarch](https://help.monarch.com/hc/en-us/articles/4409682789908-Importing-Transactions-Manually)
