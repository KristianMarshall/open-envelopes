# CSV import

> An area guide: how this part of the code works now. Start from [AGENTS.md](../../AGENTS.md) (the rules for all code); another area named in quotes is in its [list of area guides](../../AGENTS.md#area-guides). Update this file in the same commit as a change to the area.

**Import CSV** on Transactions, or a file dropped on the page, adds one bank file's transactions to one account (reasons: `docs/features/csv-import.md`). The browser reads the file; the server only gets the rows to add.

## In the browser (`eb-frontend/src/Pages/Transactions/Import/`)

- `Transactions.jsx` holds the file being imported and mounts `ImportDialog.jsx` for it (loaded with the first file). `useFileDrop.js` listens on the window, and leaves a drop that something else took (the assistant's chat) alone.
- `ImportDialog.jsx` reads the file and fresh transactions once, then shows one of three screens in one dialog: `AccountScreen` (a new kind of file, or two accounts it could be for), `ColumnsScreen` (a needed column wasn't found, the dates can be read two ways, or the user asks) and `CheckScreen`, where every import ends. Full screen below `md`. It keeps the user's answers; everything shown is worked out from them.
- Pure modules, each with its unit tests in `readFile.test.js` or `reviewImport.test.js`:
  - `readCsv.js`: decoding (UTF-8, else Windows-1252), Papa Parse, the header row. The first line with a date and an amount is the first transaction, the line above it the header.
  - `cellValues.js`: dates and amounts. A decimal comma is refused, not guessed at.
  - `guessColumns.js`: `choices` (a field per column, `dayFirst`, `swap`), by the column names, else by the values. `unsure` opens the columns screen by itself.
  - `toRows.js`: rows and the lines that couldn't be read. `fileBalance` finds from the balance column's steps whether the file is newest first and whether a card's balance counts what is owed as positive; a column that doesn't add up is ignored.
  - `knownFile.js`: `fileShape` (the column names, or the kinds of values) and `pickAccount` among accounts whose files look alike: the balance that continues, then shared transactions, then the only one remembered.
  - `findDuplicates.js`: same amount and day is left out; within five days is asked, unless the description is the same place (another visit).
  - `suggestEnvelopes.js`: the file's envelope, the newest past transaction of the vendor or place, money in to Available to Budget, then names and common words. `placeName.js` says what one place is.
  - `reviewImport.js`: what the last screen shows and the request's body. A place whose transactions are all left out stays in `toChoose` (`leftOut`), so the screen doesn't jump and an envelope brings it back. Balances leave out pending transactions, as the bank's and the Accounts panel do.
- `EnvelopeMenu.jsx` is the search over every envelope, one for the whole screen. It lists them as `EnvelopeField` does (`Components/useEnvelopeOptions.jsx`). On a touch screen it opens at the top and doesn't take the focus, so the keyboard neither covers it nor opens by itself. Its Autocomplete is always open, so its `onClose` closes the menu only for Escape and a choice: MUI also calls it for a tap on the empty search.
- Saving goes through `importTransactions` in `Undo/resources/transaction.js`, whose `import` step kind undoes it in one request and redoes it with the same IDs ("Undo and redo").

## On the server

- `GET /api/transaction/import` returns the remembered files (`importFile`: account, shape, choices; never the file's rows), `POST` imports and `DELETE` takes an import back (`TransactionImport.queries.js`). All or nothing, at most 500 rows, 1 MB of JSON. The assistant's `import_transactions` uses the same query, with a duplicate check of its own on the server (`matchExisting`).
- An import adds the transactions, gives an empty account its starting balance (`balance`), covers each envelope's history with a transfer a month from Available to Budget ("Imported history"), and marks the account's pending transactions that the file has as posted (`postedIDs`).
- When the account ends on the bank's own balance (`reviewImport.js`'s `checkedDate`), the import is also a check of the account ("Checking an account", [account-check.md](account-check.md)): the file's last day becomes its last-checked date, unless it has a later one. Undoing the import puts the date back (`checkedBefore`).

## Old transactions and the starting balance

`StartingBalance.queries.js`. `account.accountBalanceDate` is the day an account's starting balance was entered. A transaction from before it is in that balance already, so every query that adds, changes or deletes transactions runs its change through `keepBalances`: the starting transaction is corrected by the same amount the other way and dates back to the oldest one. A new query that writes transactions must do the same. What it corrected comes back as `corrections`, which Transactions says in a message (`correctionText.js`). By hand there is no covering transfer. The correction goes to every tab, the own one too, by server-sent event. An account without a starting balance has no such day, and its transactions simply add up.

An import can start a card below zero. Settings > Accounts accepts such a balance while it is unchanged; typing one stays refused.
