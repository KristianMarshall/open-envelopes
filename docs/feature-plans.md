# Feature plans

Ideas being planned, with what the grid offers, the open questions and a
proposed order. Started 2026-11-08. Each feature gets its own branch once
agreed; move a feature's details into its own doc (like
`got-paid-rework.md`) when it grows.

Status (2026-11-08):

- **Bulk delete on Transactions: built** (selection, Delete selected, one
  undo step, bulk `DELETE`); full suite 310 passed.
- **Fill handle prototype: done**, findings in `docs/prototype-fill-handle.md`
  (code on branch `prototype/fill-handle`). Fill, Ctrl+D and paste work for
  every Transactions field once each column has a paste parser, and a fill
  can be one undo step; but not on touch, and only within the current page.
  Recommends A (fill/paste) + B (an "Edit selected" dialog for touch), about
  3-4 days on Transactions, then about half a day per grid.
- **Formula prototype: done**, findings in `docs/prototype-formulas.md`
  (code on branch `prototype/formulas`). The design works; about 4-5 days.
  Ranges by position aren't safe (use `GROUP()` and `SUM` of single
  references); the editor shows MUI's internal reference text unless MUI's
  own editor can be made to work with row editing.

After trying both prototypes (2026-11-08) the user likes both concepts; both
are parked on their branches with the feedback in their docs, to be picked up
another day:

- Fill handle: build it for desktop first, separately from bulk delete; look
  for a better touch solution than the "Edit selected" dialog.
- Formulas: click-to-reference didn't work; wanted a growing (multiline)
  formula box, a live result while typing, and clicking the income to
  reference it.

- **Fill handle / paste on Transactions, desktop: built** (branch
  `worktree-agent-a19bbe5f3e570f726`, not merged yet; 2026-11-10). Cell
  ranges, the fill handle, Ctrl+D and paste for every column, one undo step
  per fill or paste, one summary message for rejected values, failed saves and
  pasted rows that don't fit on the page. The pieces are reusable (see "Bulk
  edit: fill handle and paste" in `AGENTS.md`); Envelope Transfer and Net
  Worth can adopt them in a few lines each. Touch screens are unchanged: the
  touch path (an "Edit selected" dialog, or another idea) is still to do.

- **Global undo and redo: built** (2026-11-14), plan in
  `docs/global-undo.md`. One history for the whole app instead of one per
  grid, kept across pages, with the buttons in the top bar and Ctrl+Z/Y
  anywhere (`src/Undo/`). Phases 1-3 in 2.16.0; phase 4 (Dashboard, split,
  Net Worth settings, group renames, envelope delete with moved balance)
  after it, full suite 389 passed. Not covered: added groups (the API can't
  delete a group).

- **Budget assistant: planned** (2026-11-14), plan in
  `docs/ai-assistant.md`. A chat panel opened from the top bar (MUI X Chat)
  whose assistant works through tools, and the same tools served over MCP
  for the user's own agent. Provider-neutral through the Vercel AI SDK,
  Anthropic first. Eight phases on a `feature/assistant` branch, merged in
  stages; the MVP is a read-only assistant. Decided: the AI SDK,
  `oidc-provider` for MCP tokens, Sonnet as the default with a provider and
  model picker in the app later, and approval before changes as a setting
  (ask for everything by default).

Bulk delete is finished: Transactions and Envelope Transfer (other grids
probably don't need it), from the toolbar button or the Delete/Backspace key.

## 1. Multi-row selection and bulk changes

Goal: act on several rows at once.

- **Bulk delete:** select rows, delete them in one go.
- **Bulk edit:** e.g. after adding 10 transactions, give them all the same
  date without editing each.

Grids that would get it, in order: Transactions, Envelope Transfer, then Net
Worth entries. The Settings grids (Accounts, Vendors, Budget Config) probably
don't need bulk delete; Budget Config may want bulk edit (see 2).

### What MUI X Premium 9.17 offers

All of this is in the installed version (`@mui/x-data-grid-premium` 9.17.0)
and none of it is marked experimental.

| Feature | Props | What it does |
| --- | --- | --- |
| Row selection | `checkboxSelection`, Ctrl/Shift click | A checkbox column; select rows one by one or as a range. `rowSelectionModel` / `apiRef.current.getSelectedRows()` give the selection. No built-in delete UI. |
| Cell selection | `cellSelection` | Select a range of cells by dragging, Shift+click or Shift+arrows, like a spreadsheet. |
| Fill handle | `cellSelectionFillHandle` | A handle at the bottom-right of the selected range; drag it down to copy the values into the rows below (Excel-style). Ctrl+D fills down, Ctrl+R fills right. Copies values; no series/incrementing. |
| Clipboard paste | (on by default) | Ctrl+V pastes a copied range, e.g. from a spreadsheet or another part of the grid. |
| Formulas | `featureDependencies={{ formula }}`, column `allowFormulas` | Spreadsheet formulas in cells (`=price * quantity`, `=A1 + B2` with `formulaA1Notation`). See 2. |

How these save: fill and paste both go through our `processRowUpdate`, one
call per changed row, so the existing save, validation and SSE code is reused.
The grid fires `clipboardPasteStart` / `clipboardPasteEnd` around each paste
and each fill.

Today every grid sets `disableRowSelectionOnClick` and none uses
`checkboxSelection` (it is commented out in four grids).

### Bulk delete (proposed first)

- Turn on `checkboxSelection`. Keep `disableRowSelectionOnClick`, so clicking
  a row still just focuses/edits it and selection is only through the
  checkboxes.
- A **Delete selected (n)** toolbar button, shown when rows are selected,
  with a confirm dialog ("Delete 10 transactions?").
- **Select all**: by default the header checkbox selects every row, not just
  the page. For deletes that's risky; use `checkboxSelectionVisibleOnly` so
  it selects the visible page only.
- **Backend:** a bulk `DELETE` taking a list of IDs, run in one
  `transactionWrapper` (all or nothing; SSE events go out after the commit).
  The alternative, one request per row, is simpler but can stop half-way and
  revalidates the page once per row.
- **Undo:** one step for the whole delete. `gridHistory.js` already has a
  batch step for Got Paid (`recordAdd`); add its mirror, `recordDeleteMany`,
  whose undo restores every row with its ID.
- New rows (not yet saved) in the selection are just dropped from the grid.
- Rows deleted by another session drop out of the selection.

### Bulk edit: three ways to do it

**A. Fill handle (spreadsheet style).** Select the date cell of the first
row, drag the handle down over the other 9 (or select the range and press
Ctrl+D). Built in, quick with a mouse, also works for envelope, account,
vendor and memo. Pasting a column of values from a spreadsheet works the
same way.

- Needs a prototype: it isn't documented with `editMode="row"`, our
  custom edit cells and value types (Luxon dates, envelope/account IDs shown
  as names) need checking, and touch support isn't documented (the Fold is a
  target device).
- Undo would currently record one step per row. Group everything between
  `clipboardPasteStart` and `clipboardPasteEnd` into one step (a batch
  version of the edit step).
- Each row saves separately (10 PATCHes, 10 balance refreshes). Fine at
  first; a bulk `PATCH` can come later if it's slow.

**B. "Edit selected" dialog.** Select rows with the checkboxes, click
**Edit selected (n)**, choose a field and a value (date, envelope, account,
vendor, pending...), apply. Explicit and touch-friendly; one bulk `PATCH`,
one undo step. More UI to build.

**C. Edit one, apply to the selection** (the original idea). With rows
selected, editing a field in one of them offers to copy the change to the
others ("Set the date of the 9 other selected rows too?"). Natural, but
implicit: an edit that should only touch one row needs the prompt or the
selection cleared first. Same backend and undo work as B.

**Proposal:** A first on desktop, if the prototype works with row editing; B
(or C) as the touch-friendly way, decided after trying A.

### Decided (2026-11-08)

- **Every field** can be bulk edited (e.g. a batch of grocery transactions, or
  setting them all to one account).
- **Start on Transactions**, settle the approach there, then port it to the
  other grids. Write it as reusable pieces (a selection toolbar button with
  its confirm dialog, the history steps in `gridHistory.js`, a bulk endpoint
  pattern on the backend) so each page only wires them up.
- Bulk edit approach: decided after the fill handle prototype.

### Bulk delete: pieces (Transactions and Envelope Transfer)

- `useGridRowHistory`: `recordDeleteMany(rows)`, one step; undo restores
  every row with its ID (as `recordAdd` in reverse).
- A reusable toolbar button, **Delete selected (n)**, shown while rows are
  selected, with a confirm dialog; the page passes what deleting means.
- `DELETE /api/transaction` also takes `{ ids: [...] }`: all deleted in one
  `transactionWrapper`, or none (400) if one is missing.
- Delete or Backspace on a cell opens the same dialog while rows are
  selected (not in a row being edited; with nothing selected the keys keep
  the grid's clear-and-edit).
- Shared pieces: `utils/deleteGridRows.js` (the page's `onDelete`) and
  `tableDeleteMany` in the backend's `db.js`; Envelope Transfer wires them up
  in about 40 lines.
- Transactions: `checkboxSelection` with `checkboxSelectionVisibleOnly`;
  unsaved new rows are just dropped; a row being edited leaves edit mode
  first; the selection is cleared afterwards; balances refresh once.

## 2. Formulas in Budget Config

Goal: a budget can be a formula, kept so it can be changed later. E.g.
`=12.99 * 1.13` (price plus tax): to raise it to $2.00 before tax, click the
cell, see the formula, change `12.99` to `14.99`. Today the calculator in the
amount cell (`CurrencyEditCell`, `fast-formula-parser`) works it out but only
the result is saved, so the formula is lost. A budget can also refer to other
envelopes' budgets (`=A1 + B1 + 12.33`), like a spreadsheet. Budget Config
only; other grids keep the calculator.

Agreed (2026-11-08): store both the formula and its value; the backend never
evaluates formulas; recalculation doesn't need to be live on the server.

### Proposed design

- **Storage:** a new nullable text column, `category.categoryBudgetFormula`
  (with a migration), next to `categoryBudget`. The backend only stores it
  (checks it starts with `=` and isn't too long). Everything that reads budgets
  (Got Paid, the Monthly column, the Dashboard, "To Allocate") keeps reading
  `categoryBudget`, unchanged.
- **Engine:** MUI's formula feature on Budget Config's Budget column
  (`allowFormulas`, `formulaA1Notation`). The cell shows the value; editing it
  shows the formula, like Excel. It also gives reference autocomplete,
  highlighting of referenced cells and a fill handle that adjusts references.
  A reference to another envelope is stored by its row ID
  (`categoryID`), so renaming, reordering or adding envelopes doesn't break
  it; A1 (`B4`) is only how it's shown while editing. Ranges (`SUM(B2:B5)`)
  are stored by position on screen, so they can shift when envelopes are
  added: allow them only if the prototype shows that's manageable.

### What gets saved when something is edited

1. **A formula is typed:** save the formula and its result.
2. **A plain number is typed:** save the number and clear the formula (as in
   Excel, typing over a formula replaces it).
3. **A budget that other formulas use changes:** the grid recalculates the
   envelopes that depend on it (directly or through others). Every envelope
   whose result changed is saved in the same request, as one undo step. So
   the stored values always match the formulas, and Got Paid never uses a
   stale budget.
4. **A circular reference or an error (`#REF!`, `#DIV/0!`):** refused, like
   an invalid amount today (the cell is outlined in red).
5. **An envelope used by formulas is deleted:** the delete dialog lists the
   envelopes that use it. If it's deleted anyway, their formulas show `#REF!`
   and keep their last value until fixed. Hidden envelopes keep working.
6. **A budget is changed outside Budget Config** (the Dashboard's budget
   cell, once it shows the budget; see KNOWN_ISSUES): make that cell
   read-only, with a "set in Budget Config" hint, for envelopes that have a
   formula or are used by one. Otherwise their dependents would go stale,
   since only Budget Config can recalculate.
7. **Other sessions:** the formula is sent in SSE events like any field.

### Decided (2026-11-08)

1. **A reference can use either amount, the user picks.** Budget Config
   shows both the Budget (for the envelope's own frequency) and Monthly
   columns, so referring to a Budget cell gives the original amount and
   referring to a Monthly cell gives the monthly one (a yearly $1,200
   insurance budget: $1,200 or $100). Custom functions such as a group total
   default to monthly, with an option for the original amounts.
2. **The Dashboard's budget column shows the monthly value** and edits like
   Budget Config: editing shows the formula, and saving recalculates the
   envelopes that depend on it. (This replaces rule 6 above.) The Dashboard
   column is blank today (KNOWN_ISSUES); this fixes that too.
3. **As open as possible:** sums and ranges (e.g. a group's total), and
   values from outside the grid such as the paycheck amount, probably as
   custom functions (`PAYCHECK()`, `GROUP("Bills")`) via MUI's
   `formulaFunctions`. Every such value is another thing whose change must
   recalculate and save the budgets that use it.

### Open questions

- ~~What is "the paycheck amount"?~~ Answered: Budget Config's sidebar
  stores "Avg Paycheque" and "Frequency" as the budget and frequency of
  Available to Budget (category 1); "Monthly Income" = paycheque ×
  frequency / 12. So `PAYCHECK()` returns the Avg Paycheque and `INCOME()`
  the monthly income; changing either sidebar field recalculates and saves
  the budgets that use them, like editing a budget cell.
- Whether the Dashboard can share Budget Config's formula engine (its rows
  and fields differ) or needs its own evaluation of the same stored formulas:
  the formula prototype checks.

## Proposed order

1. Prototype on a branch (about a day): turn on `checkboxSelection`,
   `cellSelection` and `cellSelectionFillHandle` on Transactions, try them
   with row editing, our edit cells and touch; and turn on MUI formulas on
   Budget Config's Budget column with our currency cell, references and the
   dependent recalculation. Note what breaks.
2. Bulk delete with one undo step and a bulk delete endpoint (Transactions,
   then the other grids). About a day with tests.
3. Bulk edit, the approach chosen after the prototype, with one undo step per
   fill/paste/apply. One to two days.
4. Budget Config formulas: migration, storage, MUI formulas on the Budget
   column, saving dependents in one request and one undo step, delete
   warning, Dashboard rule. About two days with tests.

## 3. List view on phones

Status (2026-11-10): **Transactions is the pilot and is built** (branch
`worktree-agent-a364647bda4af3040`, not merged). The other grids follow.

Below 600px (the cover screen; one constant, `LIST_VIEW_BREAKPOINT` in
`eb-frontend/src/Hooks/useListView.js`) MUI X's list view shows one card per
row instead of columns, and rows are edited in a full-screen dialog because
list view has no inline editing. The inner screen (875px) and desktop keep
the normal grid. How a grid adopts it is in AGENTS.md ("List view on
phones"); the shared pieces are `Hooks/useListView.js`,
`Components/RowEditDialog.jsx` (dialog shell), `Components/AmountField.jsx`
(amount with formulas and a sign flip), `Components/ListViewSortControl.jsx`
(toolbar sort menu) and `utils/amount.js`.

### What the pilot does

- Card: vendor (else memo) bold with the amount on the right (red or
  green), then envelope, account and short date, a "Pending" chip and the
  grid's pending tint. Memo is not on the card when there is a vendor (it is
  in the dialog and found by search).
- Tap a card (or Enter on it) to open the dialog with every field: date
  (MUI chooses the modal or popover picker), amount (formulas, sign flip button), envelope,
  account, vendor (clearable, new names from "Add"), memo, pending switch,
  and Delete. Same validation as the grid cells. Saving uses the page's
  `saveTransactionRow`, updates the grid with `updateRows`, records the undo
  step (edit, created, deleted) and revalidates once, so the toolbar's Undo
  and Redo work for dialog edits. Cancel, or Save with no change, sends
  nothing.
- Toolbar: Add (opens the dialog empty), Sort (date or amount, either way),
  CSV export, Undo, Redo and search. Columns, Filters and bulk delete are
  left out, and so is the selection checkbox: bulk delete stays a desktop
  and inner-screen feature.
- Split is not offered in list view (it is a row action that adds an inline
  row); the desktop and inner screens have it.
- The PATCH now sends `vendorID: null` for a cleared vendor (it sent nothing,
  so clearing a vendor never saved, on the desktop grid too).

### What the other grids need

Each needs a card (`renderCell`), a dialog form like `TransactionEditDialog`
and the wiring in its page (about half a day each once the pieces exist):

- **Envelope Transfer**: card "From → To" with the amount; second line date
  and memo (and an "Extra" chip). Dialog: date, amount, from, to, memo,
  Extra. "Got Paid" stays a toolbar action.
- **Net Worth entries** (done 2026-11-14): card item and amount; second line
  date and memo. Dialog: date, item, amount (sign by the item's type), memo.
  Not yet: creating a new item from the dialog (the desktop edit cell's
  "Create new"); a failed delete closes the dialog without a message, as the
  page's delete only logs it.
- **Dashboard** (done 2026-11-13): Available to Budget is the first card,
  tinted, with the month's income and what was budgeted out of it. Group
  header rows are 36px headings with the group's balance. Each envelope card
  shows name and balance, then "Spent X · Budgeted Y of Z" (Z is the monthly
  budget) and a bar for how much of it was moved in this month. Tapping an
  envelope opens a dialog: name and budget (for its frequency, with the
  monthly amount as help text), its balance, activity and budgeted as
  read-only figures, and Delete only when the balance is 0. Add (toolbar)
  asks for the group too; moving an envelope to another group stays in
  Budget Config. No undo yet (the Dashboard has no grid history).
  - "Move money here" (done 2026-11-14): a button in the envelope's dialog
    opens the transfer dialog (`TransferEditDialog`, which works without a
    grid when given no `apiRef`/`history`, and takes `initial`) with this
    envelope as the destination, Available to Budget as the source and an
    overspent envelope's shortfall as the amount. No undo on the Dashboard.
- **Budget Config and Accounts**: cards for envelopes (name, group, monthly
  budget, frequency) and accounts (name, balances, hidden), edited in
  dialogs; add group and add envelope in the toolbar.
- Vendors is a single column and may only need the narrow grid it has.
