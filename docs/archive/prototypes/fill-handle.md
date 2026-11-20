# Prototype: cell selection, fill handle and paste for bulk edits (Transactions)

**Status: archived.** Built as "Bulk edit: fill handle and paste" (AGENTS.md).

Throwaway prototype of option A in `docs/status.md` section 1. Findings only; the code, on branch `prototype/fill-handle` (2026-11-08), is for reference and is not meant to be merged as is.

Setup: MUI X Premium 9.17.0. `Transactions.jsx` got `cellSelection`, `cellSelectionFillHandle`, per-column `pastedValueParser`s, `onClipboardPasteStart/End`, `onProcessRowUpdateError`. `gridHistory.js` got `recordSaveMany`. Probes are `@probe` tests at the top of `tests/specs/interactions.spec.js` (they reset the transactions table through `docker exec` between probes). Screenshots are in `docs/archive/prototypes/fill-handle/`.

## 1. Does it coexist with row editing and the custom edit cells?

Yes.

- Single click selects one cell (`getSelectedCellsAsArray()` returns it) and a small blue fill handle appears at its bottom-right corner (see `prototype-fill-handle/probe1-range.png`). Our cell styles do not hide it.
- Double-click still starts **row** edit mode for every column (date, amount, envelope, account, vendor, memo, pending): 7 editors open each time, and the custom edit cells (Luxon date picker, currency, autocompletes) work as before.
- Shift+click and Shift+arrows select a range; mouse drag selects a range too.
- A double-click inside a multi-cell range collapses the selection to that one cell and edits it.
- `checkboxSelection` and `cellSelection` coexist: with the checkbox column on, 35 checkboxes rendered (34 rows + header), one row could be checked while 3 cells were range-selected, double-click edit still worked, and Ctrl+D still filled the cell range (row selection plays no part in Ctrl+D). Paste is the only place where row selection matters (from MUI's source, not tested): with rows checked and no cell range, a multi-row paste goes to the checked rows, so a bulk-delete selection and a paste could surprise each other.
- Clicking a cell of another row while a row is in edit mode ends the edit and saves, as before.

## 2. Fill down each column

Out of the box almost nothing worked; with a `pastedValueParser` per column everything does.

The grid serialises the source cell with its `valueFormatter` (`"Mon, Dec 19, 2022"`, `"-$42.18"`, the envelope's name, `"true"`) and passes that **text** to `pastedValueParser` (else `valueParser`). Without our parsers:

| Column | What happened |
| --- | --- |
| Date | `processRowUpdate` got a JS `Date` (the date column's built-in parser); `saveTransactionRow` only converts Luxon, so the PATCH sent `2022-12-19T00:00:00.000Z` and MariaDB answered **500** (strict mode) |
| Amount | `"-$42.18"` parsed to `NaN`, so `null`; **500** (`transactionAmt` cannot be null) |
| Envelope, Account, Vendor | MUI's singleSelect parser compares the text to the option **value** (the ID, strictly), so `"Dining Out"` never matched: **silently nothing happened**, `processRowUpdate` not even called |
| Memo | works (string) |
| Pending | works, but arrives as `true` while the loader's data is `1`/`0` (every fill then looks like a change) |

Parsers written for the prototype (about 30 lines, in `Transactions.jsx`):

- Date: try `yyyy-MM-dd`, `ccc, LLL dd, yyyy` (our own display format, which is what a fill hands over) and Luxon's localised short date `D`, then ISO; return a Luxon `DateTime` (what the date edit cell produces), or `undefined` to leave the cell alone.
- Amount: strip `$`, `,` and spaces, `(5.00)` is `-5`, a unicode minus is `-`; `NaN`, empty and `0` return `undefined` (same rule as `currencyColumn`'s validation). Formulas (`=1+2`) are dropped, not evaluated.
- Envelope/Account/Vendor: match the text, case-insensitively, against the option name or the ID; return the ID. Unknown text returns `undefined`; empty text clears the vendor only.
- Pending: `true|1|yes|y|x|✓` is `1`, anything else `0`.

With those, on clean data (`@probe` 5 and 6), each of the seven columns filled onto three rows below the source: `processRowUpdate` got the right `newRow` (Luxon `DateTime`, `Number` IDs, `String` memo, `Number` 0/1), the PATCH succeeded, and the values survived a reload. Ctrl+D (select the source and the target cells with Shift+click, press Ctrl+D) gave the same results; with a single cell selected it fills the one row below (from MUI's source, untested).

Behaviour to know:

- `processRowUpdate` is called for all target rows **in parallel** (MUI wraps them in `Promise.all`), so the PATCHes go out at once and finish in any order.
- Fill, paste and Ctrl+D **skip our `preProcessEditCellProps`** validation (the "envelope is required", amount checks). The parsers must enforce the same rules (they return `undefined` to skip a value); the backend is the last line.
- Rows whose value would not change are not saved (`equalRow` in our `processRowUpdate`), but my first version still revalidated; skip that when nothing changed.
- Fill and paste only reach rows on the **current page**: MUI uses the visible (paginated) rows. With `autoPageSize` the page is as tall as the window (18 rows in a 1100px-high window). A 30-row fill needs a window that shows 30 rows (the test used a 1900px-high one, 34 rows on one page). That is a real limit for "add 30 rows and give them all one date" on a laptop.
- Ctrl+D with a row in edit mode: the next row gets the cell's *stored* value (not the half-typed text) and the edited row is committed as the selection moves. Sane, not harmful.
- One hang I could not explain: in a scripted sequence (check a row checkbox, click a cell, Shift+click two rows down, screenshot, double-click the first cell, type, Ctrl+D) the page stopped responding for the rest of the test, twice. Five bisected variants (with and without the checkbox, screenshots, extra evaluates) did not reproduce it. Worth watching if this is built, but I could not pin it on the grid or on our code.

## 3. Paste

Works with the parsers above. Copied a column as clipboard text (`navigator.clipboard.writeText`, then Ctrl+V with the first target cell, or a Shift range, selected):

- Envelope `Groceries / Dining Out / Rent`, Account `Cash / Savings / Chequing`, Vendor by name: all mapped to IDs and saved.
- Date `2022-12-01` works. `01/12/2022` is **ambiguous**: Playwright's `en-US` browser read it as 12 January (Luxon `D` follows `navigator.language`). Spreadsheets in the user's locale paste in that locale, so this is probably right in real use, but there is no way to know; ISO dates are safe.
- Amount `-12.50`, `$-14.50`, `1,234.50`, `(5.00)` work; `=1+2` is skipped.
- Pending `true/false/1`, Memo: work.
- One value pasted onto a selected range fills the whole range (`Groceries` onto 3 cells). One column of values onto one selected cell goes down from that cell.
- Copy within the grid: Ctrl+C on a 2-column, 2-row range puts tab/newline text on the clipboard (`"Dining Out\tChequing\r\n..."`, display names) and pasting it at another cell fills a 2x2 block through the same parsers.
- Anything the parser rejects is silently skipped: the user gets no message that 1 of 10 pasted cells did not apply. Worth a snackbar from `onClipboardPasteEnd` (compare the number of pasted cells with `newRows.size`).
- A rejected save (HTTP 500) goes to `onProcessRowUpdateError` per row (without that prop MUI logs a one-time error). The other rows still save.

## 4. Undo: one step for a whole fill or paste

Prototype: `recordSaveMany(pairs)` in `gridHistory.js` publishes one `historyRowsEdited` event holding `{ id, changes }` for each row (same per-field `from`/`to` as `recordSave`). Its handler validates every row (a row changed elsewhere since invalidates the step, as for a single edit) and undo/redo apply the rows one after another through `save`, with the existing `batchEach`, so a failure part-way puts the finished rows back (as the batch-created step does).

Wiring in the page, 12 lines: `onClipboardPasteStart` sets a ref `pasting`; `processRowUpdate` skips its own `recordSave` and `revalidate` while the ref is set; `onClipboardPasteEnd({ oldRows, newRows })` builds `[newRow, oldRow]` pairs from the two Maps, calls `recordSaveMany`, and revalidates once. `newRows` only holds rows whose save succeeded, so failed rows are naturally left out of the step.

Checked (`@probe` 5, 7):

- Two separate fills (memo, then date) onto 3 rows = two steps. Undo once restored the dates only, undo again the memos (equal to the original data), redo twice gave the filled state back; reload matched. Undo/redo of a 30-row step worked (below).
- Error part-way: with the second PATCH answered 500, 2 of 3 rows saved; the grid kept the unsaved row as it was; the step covered the two saved rows; undo restored both (2 PATCHes), reload matched; a snackbar appeared for the failure.
- Undo failing part-way (second PATCH of the undo 500): the grid ended up as before the undo, the finished row was put back (the revert PATCH went through), the Undo button stayed enabled and a snackbar showed the error. Server after reload equals the filled state.
- `clipboardPasteEnd` is published after every row settled (`Promise.all`), also when some fail, and also for Ctrl+D and the fill handle (they publish the same events). I did not find a case where start had no end, other than a fill that targets nothing.
- Caveats: (a) steps are recorded only for saved rows, but a fill into an unsaved new row (`newRow`) would POST through `processRowUpdate` and `recordSaveMany` has no "created" handling (untested); (b) only one paste may be in flight; the `pasting` ref would swallow a normal row edit saved in the same instants (a user cannot realistically do that in under a second, but a slow network widens the window); (c) the step undoes by N sequential PATCHes (see 5).

## 5. Saving, performance

30-row fill (one source row's Envelope..Memo selected, fill handle dragged down 30 rows, tall window), dev server, localhost:

- Fill: 30 `PATCH /api/transaction` in **~0.7 s** until `clipboardPasteEnd`, plus **one** revalidation of the loaders (8 GETs) after my change; before it, each row triggered its own (3 rows: 3 x 8 GETs, so 30 rows would be 240 GETs).
- Undo of the grouped step: 30 sequential PATCHes, ~0.8 s, one revalidation. Redo likewise.
- Other open tabs of the user: every PATCH sends its own SSE event, and each event makes the other tab revalidate. 30 events is 30 revalidations there.
- A bulk endpoint (`PATCH /transaction/bulk` taking `[{ transactionID, ...fields }]`, one `transactionWrapper`, SSE events after commit) is not needed for speed on a home server. Its value is **atomicity**: all rows or none, so the partial-failure handling above (the part-saved fill, the revert in the batch step) and the 30 SSE events largely disappear. I would do it only if all-or-nothing matters to the user; the single-row PATCH route keeps working for everything else. `updateTransaction` is a thin `tableUpdate`, so a bulk version is about 20 lines backend plus the grid sending one request: the fill would then need to be intercepted (see below) because MUI calls `processRowUpdate` per row.
- To send one request we could use `onBeforeClipboardPasteStart`/`processRowUpdate` to collect and flush on `clipboardPasteEnd`, but `processRowUpdate` must return the saved row to MUI at that moment, so it would have to resolve with the new row optimistically and fail the batch later. Not recommended; keep per-row PATCH.

## 6. Touch (480x1120, `isMobile`, `hasTouch`, signed-in context)

**Does not work.** (`probe9-after-drag.png`)

- A tap selects one cell and the fill handle shows as a ~5 px square (MUI's hit area is 16 px).
- Dragging from the handle with real touch events (CDP `Input.dispatchTouchEvent`) produced only `touchstart`/`touchmove` events, no mouse events, no fill (`clipboardPasteStart` never fired). The grid's fill and its drag selection listen to `mousedown`/`mousemove`/`mouseup`.
- A range cannot be selected: there is no Shift on a phone, and two taps select just the second cell. Double-tap still edits the row.
- Ctrl+D, Ctrl+R and paste need a keyboard (paste could come from the system menu on a focused cell, untested).
- The cover screen shows 3 columns at a time, so a fill across several columns would not be reachable anyway.

So on the phone/Fold cover screen, A gives nothing; B or C is needed there if bulk edit must work on touch. The inner screen was not tested separately.

## 7. Console, visual and keyboard

- Console: no errors or warnings from fill, paste or Ctrl+D in the successful runs other than the license message and the Playwright service worker one. A rejected save shows the browser's own `Failed to load resource ... 500` line.
- Visual: the fill handle, the range tint and the focus outline all render; the pending-row (orange) and zebra stripes remain visible under the selection. The selected range uses MUI's default light-blue tint (`probe1-range.png`); a dark-mode check was not done.
- Keyboard: Ctrl+D and Ctrl+V while a row is in edit mode: Ctrl+V pastes into the input (MUI ignores paste when a cell is in edit mode); Ctrl+D fills the next row, see 2. Ctrl+Z inside the text field stays the field's (our `keepInField` guard kept working; headless Chromium did not undo the typing, so I could not observe the native undo). Ctrl+Z on the grid is MUI's; I only used the toolbar Undo/Redo buttons for the grouped step.
- Selecting by checkbox and by cells at the same time is possible and looks confusing (see `1`); decide whether a checked row should block fills.

## 8. B (dialog) and C (apply an edit to the selection): effort and reuse

- Both need the same three pieces as A: a way to say which rows (checkbox selection, from the bulk-delete agent's work), a save for N rows, and a grouped undo step. `recordSaveMany` is exactly that step; the save is the per-row `saveTransactionRow` (or a bulk endpoint).
- **B, "Edit selected" dialog** (fields: date, envelope, account, vendor, memo, pending; only ticked/filled fields apply): no grid internals involved, so the least risky; a form with the existing autocomplete/date components outside a grid cell (the edit cells are bound to the grid API, so the dialog needs thin non-grid versions, or MUI TextField/Autocomplete directly), then `rows.map(row => ({...row, ...changes}))`, `saveTransactionRow` each, then `recordSaveMany`. Roughly 1 to 1.5 days for Transactions, less per extra grid once the dialog takes a column list.
- **C, edit one selected row and offer to apply to the others**: uses the real edit cells (no new form), but it hooks `processRowUpdate`: when the edited row is one of several checked rows, ask "apply to 9 other rows?" (snackbar or dialog) and apply the changed fields to the rest, with the same `recordSaveMany`. About 1 day, harder to discover and to explain; it also changes what a single-row edit means whenever rows are checked.

## 9. Recommendation

**A + B.** A alone leaves the phone/cover screen without bulk edit (section 6), and its parsers, current-page limit and silent skips need explaining. B alone loses the spreadsheet workflow the user asked about (paste a column, drag to fill), which costs little to keep once the parsers exist. C is clever but overlaps both; skip it unless B turns out heavy on the phone.

If A is built, the reusable pieces so other grids can adopt it:

1. `useGridBulkEdit(apiRef, history, ...)` or an addition to `useGridRowHistory`: returns the `onClipboardPasteStart/End` handlers, the `pasting` ref, and wires `recordSaveMany` and a single `onChange`. Per grid it then costs three props. `recordSaveMany` plus the `historyRowsEdited` handler already exist in `gridHistory.js` here (about 55 lines, same `batchEach` safety as `recordAdd`).
2. Column parser helpers in `Components/CustomColumns/` (`pastedValueParser` for date, currency, option-by-name; reuse by Envelope Transfer, Net Worth, Budget Config), so the display format and the parser stay together and enforce the same validation as the edit cells.
3. A snackbar for skipped/failed cells from `onClipboardPasteEnd` (pasted cell count versus `newRows.size`) and `onProcessRowUpdateError`.
4. Decide the current-page limit (a "rows per page" bump, or a note), and what a checked row means for paste.
5. Tests: fill and paste per column, undo/redo of a step, error part-way, and "touch has no fill" so the dialog is the touch path.

Effort for A on Transactions: about 1.5 to 2 days (parsers, hook, tests, snapshots for the toolbar/cell styling), then roughly half a day per extra grid. A + B: about 3 to 4 days for Transactions, B again about half a day per grid. A bulk PATCH endpoint adds a day and is optional.

## Surprises

- The default fill/paste is unusable for this grid's data model: dates become JS `Date` (500), amounts parse the formatted text (500), and the three single-selects match IDs not labels, so they silently do nothing.
- Fill writes whatever the grid *displays*, so our own display formats are part of the parsing contract.
- All rows of a paste are saved in parallel, not in order.
- Fill is confined to the current page, which `autoPageSize` makes as small as the window.
- No touch support for range selection or the fill handle.
- One unexplained page hang in a long scripted sequence (section 2), not reproduced in bisection.

## User feedback (2026-11-08)

Tried by the user on the prototype: many bugs (expected for a prototype), but
the user likes the concept. Parked here; pick up from this branch.

- Build it for desktop first, separately from bulk delete.
- No touch support is a pity, and the "Edit selected" dialog (B) isn't a
  favourite as the phone answer: look into other touch solutions before
  choosing one.
