# Formulas in Budget Config

**Status: first slice built** (2026-11-21, branch `claude/budget-formulas-8ea0d1`): storage, the grid, evaluation and the editor. What is left is at the end of "First slice". The prototype (`docs/plans/budget-config-formulas-prototype.md`, branch `prototype/formulas`) is reference only.

Goal: a budget can be a formula, kept so it can be changed later. E.g.
`=12.99 * 1.13` (price plus tax): to raise it to $2.00 before tax, click the
cell, see the formula, change `12.99` to `14.99`. Today the calculator in the
amount cell (`CurrencyEditCell`, `fast-formula-parser`) works it out but only
the result is saved, so the formula is lost. A budget can also refer to other
envelopes' budgets (`=A1 + B1 + 12.33`), like a spreadsheet. Budget Config
only; other grids keep the calculator.

Agreed (2026-11-08): store both the formula and its value; the backend never
evaluates formulas; recalculation doesn't need to be live on the server.

## Proposed design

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

## What gets saved when something is edited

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

## Decided (2026-11-08)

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

## Open questions

- ~~What is "the paycheck amount"?~~ Answered: Budget Config's sidebar
  stores "Avg Paycheque" and "Frequency" as the budget and frequency of
  Available to Budget (category 1); "Monthly Income" = paycheque ×
  frequency / 12. So `PAYCHECK()` returns the Avg Paycheque and `INCOME()`
  the monthly income; changing either sidebar field recalculates and saves
  the budgets that use them, like editing a budget cell.
- Whether the Dashboard can share Budget Config's formula engine (its rows
  and fields differ) or needs its own evaluation of the same stored formulas:
  the formula prototype checks.


## First slice (2026-11-21)

Built: migration 020 (`categoryBudgetFormula`, also in `setupDatabase.sql`), the column check, the undo body, the Budget column on formulas, saving the evaluated result, the formula bar, click-to-reference, `INCOME()` and `PAYCHECK()`. How it works is in AGENTS.md ("Budget formulas"); this section is what the spike found.

### Row shape: kept the database shape

The formula engine reads a formula's text straight from `row[field]`, so the Budget column sits on `categoryBudgetFormula` with `valueGetter: value ?? row.categoryBudget` and a `valueSetter` that writes a typed number to `categoryBudget` and clears the formula. Rows keep the database's shape, so PATCH, undo (`useUndoGrid`) and SSE (`useSSEvents`) needed no translation (only `categoryBody` passes the new field). MUI's "defines both `allowFormulas` and `valueGetter`" notice is a `console.warn` (`warnOnce` logs at warn level; it fires for a cell that holds a formula), and the e2e fixture fails only on `console.error`, so it is no blocker (it is listed as a warning in the report). Cost: the stored canonical text names the column, `REF(COLUMN("categoryBudgetFormula"), ROW(3))`, so the field name is now part of every saved formula (renaming it later would need a migration), and the autocomplete lists it (`categoryBudgetFormula  Budget`).

Other things found: the `valueGetter`'s 4th argument is the apiRef (`apiRef.current.getRowValue(...)`, which the Monthly column uses to read the evaluated budget), and the column must be `type: "string"` for a typed `=` to reach the editor (the number input drops it; the prototype's observation holds in row edit mode). A fresh database is built from `setupDatabase.sql` and skips the migrations, so the column had to go there too (caught by the e2e run).

### Editor: what to keep

Keep MUI's own editors, all three, plus a small click-to-reference helper, with A1 notation on:

- **A1 notation** (`formulaA1Notation`) is what makes the editor readable: `=B2 / 10` instead of `=REF(COLUMN("categoryBudgetFormula"), ROW(3)) / 10`, the name box says `B3`, the autocomplete inserts column letters, and a typed `B2` is converted to the ID-based reference on commit. The price is a row-number column and column letters in the header (rows count from the top including group headings), so every Budget Config screenshot and ARIA snapshot changes and row names start with a number (the test helpers `row()` allow it). A range (`B2:B5`) is positional, so `unsupportedFormulaPart` refuses `RANGE_REF`, `COLUMN_VALUES`, `ROW_POSITION`, `ANCHOR`, `FIXED` in the stored text.
- **MUI's floating editor** opens for a cell that already holds a formula in row edit mode (no change to `editMode`): monospace, references coloured, the referenced cells outlined in the same colours, the box grows to two lines as the formula wraps. It does not show a live result.
- **`FormulaBar`** in the toolbar (desktop only): edits the focused cell as a draft, colours and outlines references, shows the result live (`= 14.6787`, or `#CYCLE!`, `#REF!` as you type) and commits on Enter through `processRowUpdate` (it goes through MUI's paste path, which calls our `processRowUpdate` and `onProcessRowUpdateError`, so a refused formula shows the snackbar). It is one line: a long formula scrolls and the toolbar doesn't grow (wrapping it with CSS clipped it; not pursued).
- **First formula in a plain cell:** typing `=` into a plain cell in row edit mode gives a plain text input (works, saves, evaluates), but no colours, autocomplete or outlines until the formula is saved and the cell opened again. MUI starts its editor on a typed `=` only through a `cellEditStart` event, which row edit mode doesn't publish. The bar covers this case (select the cell, type in the bar); making the in-cell case work would need `editMode="cell"` for this grid or publishing that event ourselves (private cache). Not done.
- **Click-to-reference** (`formulaPointMode.js`) is not in MUI's grid editor; this is the least hacky version found. A mouse-down on a cell, while a formula editor has the focus and its caret is after `=`, an operator, `(` or `,`, types the cell's A1 address with `execCommand("insertText")` (MUI's editor treats it as typing, as it does for a paste) and cancels the mouse-down, mouse-up and click. The mouse-up has to be cancelled too: MUI's answer to it moves the focus to the cell, which ends the row edit (first try: the row committed on the click). It works in the floating editor and in the bar. The address is worked out from the public selectors (visible columns, filtered and sorted row ids), the same way MUI numbers them. If MUI's editor internals change, this is the piece to re-check.
- **Sidebar:** `PAYCHECK()` (Avg Paycheque) and `INCOME()` (monthly income) are custom functions from the *saved* pay (the loader's `paycheque`, made anew only when the pay changes, since the engine recalculates only when a function object is new). Clicking "Monthly Income" or the Avg Paycheque field types the call at the caret, same mechanism; the click doesn't focus or change the field.

### The four feedback points

| Point | Result |
| --- | --- |
| Click a cell to reference it | Works in the floating editor and the bar (A1 address typed, referenced cell outlined). Our code on top of MUI, not built in. A click only inserts when a value is expected at the caret. |
| The box grows while typing | The floating editor grows (wraps to two lines, tested with a long formula). The bar doesn't: one line, scrolls. |
| Result shown live | In the bar, yes, with error codes. Not in the floating cell editor (it mirrors the text into the bar but the bar's preview runs only for text typed in the bar). |
| Click the income to reference it | Works as `INCOME()` / `PAYCHECK()` in both editors. |

Screenshots: `/home/kristian/.config/Claude/side-session-notes/local_0d8b728a-f6c3-4283-9b45-b31d878c0ca0/formulas-*.png` (not in the repo).

### Dependents, drift and the pay (built, 2026-11-21)

After any save that can change a result, the grid's results are compared with the stored budgets and the differences are saved: see AGENTS.md ("Budget formulas", Dependents) for how. Choices made: one PATCH per changed row in parallel (no bulk endpoint); the edit and its dependents are one `recordSaveMany` step; the pay change and the envelopes it changed are one `payChange` step (own kind, since Available to Budget isn't a grid row); an error result is skipped except for the row being saved, so a deleted envelope leaves its dependents' stored budget and `#REF!` on screen; drift on opening the page is saved quietly with a snackbar. The API now clears a formula when a body sets the budget without one (decided), so the Dashboard, the assistant and MCP can't leave a stale formula. A typed number replaces the formula (in the grid, except one equal to its result, which MUI keeps: see the QA findings), and an empty budget is refused as before.

### What's left

1. **Other tabs and the assistant.** A pay or budget changed elsewhere while the page is open updates the grid's results (SSE events and the loader reach the grid) but not the stored budgets; they are saved the next time the page opens. Running the same settle on those events would need a rule for which tab saves (all of them would).
2. `GROUP()`, the delete dialog listing envelopes that use the deleted one, formulas on the Dashboard (its rows lack the budget and frequency), formulas in the phone dialog (typing a number there clears the formula; the bar is hidden in list view), and the first-`=`-in-a-cell editor above.
3. Re-record Budget Config's screenshots and ARIA snapshot (A1 notation). `settings-accounts` on the inner screen differed by 82 pixels in the runs here; the page isn't touched by this change, so check it on the machine that made the baselines.

## QA findings (the user, 2026-11-22): needs a QA pass

Picked up after the Portfolio ships.

1. **Hard to start a formula.** Typing `=` in a plain cell gives a plain
   text input; MUI's formula editor only appears after saving and opening
   the cell again (the first-`=` editor in "What's left" 2). After that it
   works well. **Done (2026-11-22):** the Budget column has no edit cell of
   its own (`renderEditCell: null`), so the formula feature edits every
   budget, plain numbers too, in its own editor; a first `=` gets colours,
   autocomplete and click-to-reference at once. Left: the outlines of the
   referenced cells show only once the formula is saved and opened again
   (MUI decides that when the edit starts).
2. **`NaN` shows up** in cells, and backspace can't remove it: only
   selecting all and typing a number over it does. Find where it comes from
   (a result or a typed value that isn't a number) and what the editor does
   with it.
   **Done (2026-11-22).** Cause: the column's `valueParser` returned `NaN`
   for an empty or non-numeric text (on purpose, so the edit was refused),
   and the grid's text input shows what the parser returns: emptying the
   cell showed "NaN", and each backspace ("Na") parsed to `NaN` again. The
   parser now gives a number or `null` (`parseBudgetText`), the check refuses
   anything that isn't a finite number, a lone `=` is refused with a message
   (`formulaProblem`), and the cell's formatter never shows "$NaN" for a
   result that isn't a number (`formatBudget`, e.g. `=A2`, an envelope's
   name, until the save refuses it). Nothing with `NaN` was ever saved: the
   checks before a save (`preProcessEditCellProps`, `budgetFromFormulaResult`,
   the dialog's) all refuse it.
3. **The formula bar scrolls away.** It is in the toolbar, so it's gone as
   soon as the page scrolls; it needs to stay in view (a sticky header) to
   be useful.
   **Done (2026-11-22):** the page scrolled because the grid was
   `autoHeight`. The grid's root clips its content (`overflow: hidden`), so
   a sticky toolbar can't stick; instead the grid is now the window's height
   above list view and its rows scroll inside it, as on the other pages, so
   the bar and the column letters stay in view. On the inner screen the
   sidebar sits above the grid, so the page still scrolls by the sidebar's
   height first. List view (phones) keeps `autoHeight`.
4. **Phones: formulas don't work in list view.** The envelope dialog has
   no formula editor and typing a number clears the formula ("What's left"
   2); a phone needs a way to enter and see one.
   **Done, the simple part (2026-11-22):** the dialog's Budget field shows
   the stored formula with its result under it, takes a typed `=...` (worked
   out by the grid on save, `INCOME()` and `PAYCHECK()` included, so the
   result is the grid's) and keeps the formula when another field changes; a
   typed number still clears it. Open: references. List view has no column
   letters or row numbers, and MUI's A1 conversion uses the visible columns
   (in list view, only the card), so a stored reference shows as stored
   (`REF(COLUMN("categoryBudgetFormula"), ROW(3))`) and a typed `B2` is
   refused. Choices for the user: show references by envelope name (needs
   our own conversion both ways), a picker that inserts a reference, or
   leave references to the wider screens.
5. Then a QA pass over the whole feature. **Done (2026-11-22)**, by
   reading the code and the tests (not in a browser). Fixed:
   - A number typed in the formula bar went through the currency column's
     paste parser, which refuses 0, so a budget of 0 typed there was
     ignored without a word. The column has its own parser now.
   - While a formula is an error (`#REF!` after its envelope was deleted)
     the Monthly column showed $0.00 (the error code isn't a number), and a
     formula referring to that Monthly got 0; it now uses the stored budget,
     which the formula keeps and Got Paid uses.
   - (With item 1) a click on a cell while the cell editor held a plain
     number ending in an operator (`12+`) would type a reference into it;
     only a text starting with `=` takes one now.

   Left as they are:
   - **Decided (the user, 2026-11-22): keep MUI's behaviour.** Typing a
     formula's own result over it in the grid (`24` over `=12*2`) keeps the
     formula: MUI's data-loss protection in the formula feature's
     `valueSetter` returns the row unchanged when the typed value equals the
     result, before our setter runs. The phone dialog does replace it. The
     "Dependents" note above says the same.
   - A new envelope saved while other budgets have drifted (changed in
     another tab since the page opened) records the new row in the same
     `recordSaveMany` step as an edit, so its undo is an edit, not a delete.
     Rare (drift is saved when the page opens); a fix would record the new
     row as a step of its own.
   - The unfocused Budget cell of a row being edited shows the raw number
     (`120`, not `$120.00`), as the text input did before.
   - The sidebar's pay takes `Number(text)`: `$2,500` is refused ("Enter
     the pay as a number"), while a budget takes it.
   - A budget stored as NULL (the API takes `categoryBudget: null`) can't
     be saved from a row edit until a number is typed: the check refuses an
     empty value.
   - On the inner screen the sidebar is above the grid, so the page still
     scrolls by its height before the grid's rows do.
