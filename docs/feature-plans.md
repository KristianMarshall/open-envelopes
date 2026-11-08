# Feature plans

Ideas being planned, with what the grid offers, the open questions and a
proposed order. Started 2026-11-08. Each feature gets its own branch once
agreed; move a feature's details into its own doc (like
`got-paid-rework.md`) when it grows.

Status: **planning**, nothing built yet.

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

There are two kinds of "formula", which matter differently here.

**The app's calculator formulas (already there).** Amount cells accept
`=-20-5.5` and preview the result in a tooltip
(`CurrencyEditCell`, `fast-formula-parser`); the result is what's saved.
Budget Config's Budget column uses the same cell, so typing `=1200/12` there
should already work. To check: does it, and is that what's wanted?

**MUI's spreadsheet formulas (Premium, new in v9).** Cells can hold formulas
that refer to other cells (`=A1 + B2`) and recalculate live, with a fill
handle that adjusts the references, autocomplete while typing and an optional
formula bar. The catch: the formula text is the cell's value, so
`processRowUpdate` and the backend receive `"=B2 * 2"`, not a number. The
budget columns are `DECIMAL`, so we'd either:

- **evaluate on save** (store the number, lose the live link), which is
  roughly what the calculator already does, or
- **store the formula** in a new text column next to the amount (e.g.
  `categoryBudgetFormula`) and recalculate it, so a budget can stay linked to
  another envelope's. More work, and the server would need to understand it
  too (Got Paid reads `categoryBudget`).

The new Frequency column already covers "type the yearly amount, get the
monthly one".

### Questions to workshop

1. What would a formula in Budget Config do? E.g. "Groceries = 15% of
   income", "Insurance = 1200/12", or a total of a group?
2. Is the existing calculator enough, if it works there?
3. If cells should stay linked, which values can they refer to (other
   envelopes' budgets, income, balances)?

## Proposed order

1. Prototype on a branch (half a day): turn on `checkboxSelection`,
   `cellSelection` and `cellSelectionFillHandle` on Transactions, try them
   with row editing, our edit cells and touch, and note what breaks.
2. Bulk delete with one undo step and a bulk delete endpoint (Transactions,
   then the other grids). About a day with tests.
3. Bulk edit, the approach chosen after the prototype, with one undo step per
   fill/paste/apply. One to two days.
4. Budget Config formulas, once its questions are answered.
