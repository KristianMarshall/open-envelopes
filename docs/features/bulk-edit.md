# Multi-row selection, bulk delete and bulk edit

**Status: shipped** (bulk delete 2.10.0; fill handle and paste on Transactions, desktop). How a page adopts it: AGENTS.md ("Row selection and bulk delete", "Bulk edit"). Prototype findings: `docs/archive/prototypes/fill-handle.md`. Still open: a touch path (see `docs/status.md`).

The text below is the original plan, kept for the reasons behind the choices.

Goal: act on several rows at once.

- **Bulk delete:** select rows, delete them in one go.
- **Bulk edit:** e.g. after adding 10 transactions, give them all the same
  date without editing each.

Grids that would get it, in order: Transactions, Envelope Transfer, then Net
Worth entries. The Settings grids (Accounts, Vendors, Budget Config) probably
don't need bulk delete; Budget Config may want bulk edit (see 2).

## What MUI X Premium 9.17 offers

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

## Bulk delete (proposed first)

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

## Bulk edit: three ways to do it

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

## Decided (2026-11-08)

- **Every field** can be bulk edited (e.g. a batch of grocery transactions, or
  setting them all to one account).
- **Start on Transactions**, settle the approach there, then port it to the
  other grids. Write it as reusable pieces (a selection toolbar button with
  its confirm dialog, the history steps in `gridHistory.js`, a bulk endpoint
  pattern on the backend) so each page only wires them up.
- Bulk edit approach: decided after the fill handle prototype.

## Bulk delete: pieces (Transactions and Envelope Transfer)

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
