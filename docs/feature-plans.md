# Feature plans

Ideas being planned, with what the grid offers, the open questions and a
proposed order. Started 2026-11-08. Each feature gets its own branch once
agreed; move a feature's details into its own doc (like
`got-paid-rework.md`) when it grows.

Status: **planning**, nothing built yet. The prototype (step 1 of the
proposed order) is agreed.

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

### Questions to workshop

1. Bulk edit: fill handle (A), dialog (B), edit-one-applies-to-all (C), or a
   mix?
2. Which fields need bulk edit? Date and pending seem the main ones; also
   envelope, account and vendor?
3. Should the select-all checkbox select the page only (proposed) or every
   row?
4. Does bulk delete need to work on the phone, or is desktop enough?
5. Is bulk delete wanted on Net Worth entries and Envelope Transfer, or
   Transactions only to start?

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

### Questions to workshop

1. Should a reference use another envelope's Budget (its amount for its own
   frequency) or its Monthly amount? Both columns are in the grid, so both
   could be allowed; Monthly avoids mixing yearly and monthly amounts.
2. Rule 6 (read-only budget on the Dashboard for envelopes involved in
   formulas): OK?
3. Ranges and sums over a group: needed, or are single references enough?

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
