# List view on phones

**Status: shipped** for Transactions, Envelope Transfer, the Dashboard, Net Worth entries and Budget Config. How a grid adopts it: AGENTS.md ("List view on phones"). Not built: cards for Accounts (see `docs/status.md`).

The text below is the original plan and per-grid notes.

Written 2026-11-10 around the Transactions pilot; the other grids followed.

Below 600px (the cover screen; one constant, `LIST_VIEW_BREAKPOINT` in
`eb-frontend/src/Hooks/useListView.js`) MUI X's list view shows one card per
row instead of columns, and rows are edited in a full-screen dialog because
list view has no inline editing. The inner screen (875px) and desktop keep
the normal grid. How a grid adopts it is in AGENTS.md ("List view on
phones"); the shared pieces are `Hooks/useListView.js`,
`Components/RowEditDialog.jsx` (dialog shell), `Components/AmountField.jsx`
(amount with formulas and a sign flip), `Components/ListViewSortControl.jsx`
(toolbar sort menu) and `utils/amount.js`.

## What the pilot does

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

## What the other grids need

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
- **Budget Config** (done): an envelope card shows name and monthly budget,
  then group, frequency (with the per-period budget when not monthly) and
  "Hidden" (`budgetCardText.js`); group headers are 36px headings. Tapping
  an envelope opens `BudgetEnvelopeDialog` (name, group, budget with the
  monthly amount as help text, frequency, hidden, Delete, which asks about a
  balance as the grid does); tapping a heading opens `BudgetGroupDialog`
  (rename, and Delete for an empty group). The toolbar's Add group and Add
  envelope open the dialogs empty. Saves and deletes record the same undo
  steps as the grid (`history`, `groupHistory`, `deleteMoved`). No sort or
  search (the rows are in group order and a filter would orphan the
  headings), and the pay sidebar sits above the cards as before. Changing an
  envelope's group in the dialog leaves its card under the old heading until
  the page is reloaded, as on the desktop grid (its TODO).
- **Accounts** (not built): cards for accounts (name, balances, hidden),
  edited in dialogs.
- Vendors is a single column and may only need the narrow grid it has.
