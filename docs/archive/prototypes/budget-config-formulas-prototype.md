# Prototype: MUI X formulas on Budget Config

**Status: archived.** Prototype findings for `docs/features/budget-config-formulas.md`.

Throwaway prototype (MUI X Data Grid Premium 9.17), answering the ten questions
of `docs/status.md` section 2. Not production code; not for merging.

Prototype code, for reference, on branch `prototype/formulas` (2026-11-08):

- `eb-frontend/src/Pages/Settings/BudgetSettings.jsx`: formulas on the Budget
  column, `PAYCHECK()`, `INCOME()`, `GROUP()`, the evaluate-and-diff save, the
  sidebar recalculation, a minimal undo. Marked `PROTOTYPE`.
- `eb-frontend/src/Components/CustomEditCells/CurrencyEditCell.jsx`: `formulaMode`.
- `eb-frontend/src/MuiX/dataGrid.js`: re-exports `formulaFeature` and
  `GRID_FORMULA_FUNCTIONS` from `@mui/x-data-grid-premium/formula`.
- `tests/specs/interactions.spec.js`: the `@probe` tests (they log with
  `console.log("PROBE", ...)`). Run with `TEST_TAGS=@probe`.
- There is no `categoryBudgetFormula` column yet. The prototype keeps the
  formulas in `localStorage` (`probeFormulas`, by `categoryID`) and PATCHes only
  `categoryBudget`. Flags read from `localStorage`: `probeA1` (A1 notation),
  `probeOwn` (MUI's own editor), `probeStale`.

Everything below was observed in Playwright probes unless it says "by reading
the source" or "not tested".

## Summary and recommendation

MUI's formulas fit the agreed design well enough to build on:

- A single reference to another envelope is stored by row ID and survives
  sorting, renaming, hiding, moving to another group, adding envelopes and
  reloads. Deleting the referenced envelope gives `#REF!`, as wanted.
- Evaluated values (and the formula source) are readable from outside the grid
  through the public selectors `gridFormulaLookupSelector(apiRef)` and
  `gridCellFormulaResultSelector(apiRef, { id, field })`, so "evaluate, diff
  against stored values, save the changes" is about 40 lines.
- Custom functions work, with caveats (below).

The things that need decisions or care:

1. **Ranges are positional and silently change** (sort, add, delete, move to
   another group). Do not offer `RANGE_REF`/`A1:B5` ranges; offer `GROUP()` and
   an ID-based list function instead. Disable sorting on the Budget column.
2. **Row IDs: both loaders use the array index as `id`.** `REF` needs
   `getRowId` = `categoryID` (headers `g<catGroupID>`). New unsaved rows need a
   temporary ID and a replacement after the POST.
3. **Our `CurrencyEditCell` works, but MUI's own editor (reference
   autocomplete, highlighting, A1 display) only engages on cells that already
   hold a formula**, and not in row edit mode for a typed first `=` on a number
   column. Pick a custom editor (works everywhere, no autocomplete, shows the
   canonical `REF(COLUMN("categoryBudget"), ROW(4))` text when reopened) or spike
   a cell-mode/string-column variant first.
4. **Custom functions are not dependency-tracked.** They only recalculate when
   the `formulaFunctions` object is replaced, and that happens after a React
   effect, so the diff loop must wait for it. Cycles through them are not
   detected by MUI.
5. Round every evaluated value to cents before comparing and storing
   (`DECIMAL(8,2)`); otherwise stored and evaluated values never match.
6. Any save that can change a formula result (budget, frequency, group, name,
   hidden, delete, add, the paycheque in the sidebar) must go through the same
   recalculate-and-save, not just edits of a Budget cell.

## 1. Enabling formulas on the Budget column

Setup that worked:

```jsx
import { formulaFeature, GRID_FORMULA_FUNCTIONS } from "#mui-x/dataGrid"; // re-exported in MuiX/dataGrid.js
<StripedDataGrid
  featureDependencies={{ formula: formulaFeature }}   // read once at mount
  formulaFunctions={formulaFunctions}                 // {...GRID_FORMULA_FUNCTIONS, PAYCHECK, INCOME, GROUP}
  formulaA1Notation={false}                           // see below
  getRowId={gridId} />
// column: { field: "categoryBudget", allowFormulas: true, ... }
```

- **Columns must be memoized.** The formula engine compares each column's
  `valueGetter` identity and re-evaluates everything when one changes
  (`lastColumnsSignature`). Budget Config currently re-creates `columns` on every
  render; the prototype wraps them in `useMemo` (and reaches handlers through a
  ref).
- **Our edit cell wins over MUI's editor.** `GridFormulaEditCell` renders our
  `renderEditCell` whenever it is a user function (not one of MUI's built-ins).
  It is seeded, after mount, with the stored formula source in canonical form
  (`=REF(COLUMN("categoryBudget"), ROW(4)) / 10`), never A1. Typing A1 in it
  still works: on commit MUI converts A1 to canonical (`=B3/10` became
  `...ROW(4)...`, the row of Internet), so the stored text is always canonical.
- `CurrencyEditCell` needed three changes (`formulaMode` prop): do not evaluate
  `=` with `fast-formula-parser` and save the number (today's calculator), drop
  its `=` key toggle, and re-sync its local state when MUI seeds the source after
  mount (the cell initialises `currentValue` from the evaluated value once).
  Without this a typed formula is reduced to a number before MUI sees it.
- **View mode keeps currency formatting.** `getRowFormattedValue` runs the
  column `valueFormatter` on the evaluated value (`$14.68`), and shows error codes
  (`#REF!`) bypassing it. `cellClassName` (green/red) gets the evaluated value.
- **Validation:** MUI wraps `preProcessEditCellProps`: for any `=` value it
  returns `error: false` ("permissive commit"). So the `currencyColumn`/Budget
  checks are skipped for formulas, and formula errors cannot outline the cell red.
  They have to be caught in `processRowUpdate` (see 7). Plain values keep the
  existing check.
- **`editMode="row"` and `processRowUpdate`:** work. `updatedRow.categoryBudget`
  is the `=` string (or a number) for the edited row, and it is the string in
  every other save of a formula row too (renaming, hiding, ...). The prototype
  first sent that string to the backend and got a 500 (`Incorrect decimal value`)
  on renaming/hiding a formula envelope: the PATCH body must always send the
  stored value (`budgetValue`) for `categoryBudget`.
- **MUI's own editor** (no `renderEditCell`, `formulaA1Notation`): on a cell that
  already holds a formula it shows the A1 text (`=B3 / 10`), highlights the
  referenced cell with a dashed outline in the grid, and the popup lists the
  columns (`B Budget`, `categoryBudget`, `monthlyBudget Monthly`) and functions
  with their signature (our `GROUP("name"[, "budget"])` showed up). But on a plain
  number cell in row edit mode the number `<input>` swallows `=`
  (`startedWithEquals` is only set by `cellEditStart`, which row mode doesn't
  fire), so a formula cannot be started. A `type: "string"` variant let me type
  `=B` but showed no formula editor and did not save within the probe (not
  diagnosed). Not tested: `editMode="cell"`, or typing `=` on a selected cell
  without double click.
- **A1 notation** (`formulaA1Notation`) adds a row-number column (rows
  numbered by view position, group headers included) and column letters in the
  headers (`A Envelope`, `B Budget`, `C Frequency`, `D Monthly`, `E Category
  Group`, `F Hidden`). Side effect for tests: a row's accessible name starts
  with its number (`5 Groceries ...`), so `getByRole("row", { name: /^Groceries/ })`
  breaks, and the ARIA snapshots/screenshots of Budget Config change.
- **`useGridRowHistory`:** `recordSave(saved, original)` records the field
  change with the formula string as the value, and Undo/Redo worked for a single
  edit (it called `save(row)` with the `=` string or the number). Limits in 10.
- Console: no React or MUI warnings besides the usual missing-license error.

## 2. What arrives in `processRowUpdate`, and what is stored

`updatedRow.categoryBudget` is a string starting with `=` (canonical syntax) or
a number. Observed, with the formula as typed and as stored:

| Typed | Stored source | Evaluated |
| --- | --- | --- |
| `=12.99*1.13` | `=12.99*1.13` (kept as typed) | `14.6787` |
| `=REF(COLUMN("categoryBudget"), ROW(3))/10` (Rent's Budget) | same | `120` |
| `=REF(COLUMN("monthlyBudget"), ROW(7))*2` (Vacation's Monthly) | same | `300` |
| `=SUM(RANGE_REF(COLUMN_FROM(2), ROW_FROM(2), COLUMN_TO(2), ROW_TO(3)))` | same | Rent + Internet |
| A1 `=B3/10` | `=REF(COLUMN("categoryBudget"), ROW(4)) / 10` | `8` |
| A1 `=D3*2` | `=REF(COLUMN("monthlyBudget"), ROW(4))*2` | `160` |
| A1 `=SUM(B3:B4)` (in row 10) | `=SUM(RANGE_REF(COLUMN_FROM(ANCHOR(0)), ROW_FROM(ANCHOR(-7)), COLUMN_TO(ANCHOR(0)), ROW_TO(ANCHOR(-6))))` | positional, moves with the cell |
| A1 `=SUM($B$3:$B$4)` | `=SUM(RANGE_REF(FIXED(COLUMN_FROM(2)), FIXED(ROW_FROM(3)), ...))` | fixed view positions |
| `=SUM(REF(...ROW(3)), REF(...ROW(4)))` | same | by ID, safe |
| `=PAYCHECK()/21`, `=INCOME()/10`, `=GROUP("Housing")` | same | custom functions |

Notes:

- Single refs are canonical `REF(COLUMN("<field>"), ROW(<rowId>))`; the column is
  by field name, the row by ID (a number ID is unquoted, a string ID is
  `ROW("g3")`). The text is only normalised when it came through A1 conversion.
- **The evaluated value is not on the row.** It is in grid state:
  `gridCellFormulaResultSelector(apiRef, { id, field: "categoryBudget" })` returns
  `{ type: "value", value }` or `{ type: "error", code, message }` (or `null`
  for a non-formula cell); `gridFormulaLookupSelector(apiRef)[id][field]` gives
  all of them. (`apiRef.current.getCellFormulaResult` etc. exist only on the
  private API.)
- **The result is not available inside `processRowUpdate` before the row is in
  the grid.** The prototype calls `apiRef.current.updateRows([updatedRow])`
  first; the formula pass is synchronous with it (reading the lookup after
  `await sleep(0)` already had the result), then reads the result, and
  restores the previous rows if the save is refused.
- `categoryBudget` evaluated values are not rounded: `12.99*1.13` is `14.6787`.
  Round to cents (`Math.round(v * 100) / 100`) before storing and comparing.

## 3. Referencing the Monthly column

Yes. `REF(COLUMN("monthlyBudget"), ROW(7))` evaluated through the read-only
column's `valueGetter` (`150 * 2 = 300`), without `allowFormulas` on that column.
Inside the Monthly `valueGetter` the evaluated budget of a formula row must be
read with `apiRef.current.getRowValue(row, apiRef.current.getColumn("categoryBudget"))`
(the 4th `valueGetter` argument is the API), not `row.categoryBudget`, which is
the `=` string. With that, the Monthly of a formula row is computed from the
evaluated budget (`=12.99*1.13` showed `$14.68` in both).

Caveats seen:

- **The Monthly cell can be stale** when only the evaluated value changed and
  the row object did not (I undid Rent through the history, which replaced only
  Rent: Internet's Budget showed `$120.00` and its Monthly `$130.00`). The cell
  value is cached per row object. If every recalculation also writes the stored
  value into the row (as the fixpoint does with `budgetValue`), the row is a new
  object and the cell refreshes. Alternative: derive Monthly from that stored
  number (which the engine keeps in sync) instead of the evaluated value.
- An error budget shows `#REF!` in the Budget cell but Monthly silently shows
  `$0.00` (`monthlyBudget(NaN-ish)`); show the error code there too.
- Referencing a Monthly of a row whose frequency changes recalculates the
  dependents only when the saved row changes; see 6.

## 4. Stability of stored references

Observed, A1 off, formulas set first (Groceries and Internet by ID, Emergency
Fund by position range rows 2-3, Vacation `GROUP("Housing")`):

| Action | Single `REF(.., ROW(id))` | `RANGE_REF` by position | `GROUP("name")` |
| --- | --- | --- | --- |
| Sort by Budget (asc) | unchanged | **changed**: Emergency Fund showed `$0.00` (positions 2-3 were headers), stored `1430` | unchanged |
| Sort desc / unsort | unchanged | follows positions again | unchanged |
| Rename the referenced envelope | unchanged | unchanged | unchanged (renaming the **group** would give `#REF!`, it is by name) |
| Hide (Hidden checkbox) | unchanged | unchanged | counts it (my function did not skip hidden) |
| Add an envelope (new row inserted mid view) | unchanged | shifts if the row lands inside | not tested (would be recalculated once saved) |
| Move an envelope to another group, reload | unchanged | **changed**: range now covered other rows, value dropped to 130 | **changed** to the group's new members (correct) |
| Delete the referenced envelope | `#REF!`, error propagates to every dependent (Internet, Groceries, Emergency Fund) | `#REF!` if a covered cell errors | recalculated |

- By-ID, several rows: `=SUM(REF(...ROW(3)), REF(...ROW(4)))` (variadic `SUM`
  of single refs) is stable, so it is the by-ID way to add specific envelopes.
- `COLUMN_VALUES("field")` sums the whole column in view order; it needs a real
  column field (`COLUMN_VALUES("budgetValue")` gave `#REF!`, no such column) and
  would include the group header rows and the cell itself. Not useful here.
- In A1 mode a typed range `B3:B4` becomes `ANCHOR(-7)..ANCHOR(-6)` (offsets
  from the formula's own row; it moves with the cell) and `$B$3:$B$4` becomes
  fixed view positions. Neither is by ID.
- After the delete, the dependents show `#REF!` and keep their stored value
  (`130`, `1430`) in the database until fixed, as the plan says.
- Reloading always re-evaluates: the grid shows the evaluated value even when the
  stored one differs (e.g. `Vacation` showed `$1,430` after reload against stored
  `1320`). That is a free drift detector on load (see 6).
- Group header rows are ordinary rows of the grid (data has `header: true`). They
  take part in sort (they move to the top/bottom with a sort), in positions and
  in A1 row numbers (`Housing` is row 1). They are not selectable by `REF` by an
  envelope ID but their own ID (`g3`) works.

**Recommendation:** store only `REF`-by-ID and custom functions. In the editor
refuse formulas that contain `RANGE_REF`/`COLUMN_VALUES` (validate the source
string), and set `sortable: false` on the Budget column (the other columns
already are not sortable).

## 5. Custom functions

`formulaFunctions` is a record `{ NAME: { name, minArgs, maxArgs, apply(args, ctx), signature, description } }`
(spread `GRID_FORMULA_FUNCTIONS` to keep the built-ins). `apply` receives only
engine values and the current cell, never the grid API, so inputs have to come
from a closure.

- `PAYCHECK()` returns the Avg Paycheque (`paycheque.categoryBudget` of category
  1, from the loader) and `INCOME()` the monthly income
  (`monthlyBudget(paycheque, length of its timeOpID)`), as the lead specified.
  `=INCOME() / 10` evaluated `455` (`2100 x 26 / 12 / 10`); `=PAYCHECK()/21`
  gave `100`.
- `GROUP("name"[, "budget"])` sums the monthly (or original) budgets of an
  envelope group, found by group name. It reads the stored numbers (`budgetValue`)
  of the grid's rows through a ref. It also accepted `GROUP("Housing", "budget")`.
- **Recalculation:** the engine does not know a function's inputs. The only
  trigger is a **new definition object** in `formulaFunctions` (compared by
  reference per name; an identical record is ignored; `volatile` is declared in
  the types but implemented nowhere). I rebuilt the record with `useMemo` keyed
  on a signature string of the data the functions read (stored values, frequency,
  group, name, paycheque). That works: after changing Rent, `GROUP("Housing")`
  went from `1320` to `1420`. A constant registry (`probeStale`) would never
  recalculate (by reading the source; not run).
- **It happens late.** The new registry is applied in a `useEffect` after the
  render, then a full pass runs. In my first save loop `GROUP`'s dependent was not
  in the diff because the loop looked before that effect ran: the grid showed
  `Vacation` as `$1,420` while the stored value stayed `1,320` (visible in the
  probe output). A correct loop has to wait for the effect (for example after each
  `updateRows`, `await` a state update plus `requestAnimationFrame`, or wait
  until a counter bumped inside a function's `apply` changes) and repeat until
  nothing changes. Reading the lookup right after `updateRows` is only reliable
  for built-in and `REF` dependencies.
- **No cycle detection through functions.** `GROUP("Housing")` inside a Housing
  envelope reads stored values, not cells, so MUI does not see a cycle. The
  recalculation loop must have an iteration cap (the prototype throws "Circular
  reference" after 10 passes; not exercised) or `GROUP` must be checked
  statically (the source of the edited formula plus its group).
- **Errors:** `apply` returns `FormulaScalar | FormulaErrorValue`. My first
  version returned the string `"#REF!"` and it was treated as a value (and got
  PATCHed, 500). A real error is the plain object `{ kind: "error", code: "#REF!",
  message }` (`createFormulaError` is not exported but the shape is public in the
  types). Valid codes: `#REF! #DIV/0! #CYCLE! #NAME? #VALUE! #ERROR!`.
- The autocomplete (MUI editor) lists custom functions with `signature` and
  `description`.
- `GROUP` by name breaks (`#REF!`) when the group is renamed. Consider
  `GROUP(<catGroupID>)` plus the name shown in the editor, or accept it as a
  documented limit.

## 6. Dependents: finding every row whose result changed

Approach (prototype `saveWithDependents`; the sidebar uses the same loop):

1. Put the edited row into the grid with `apiRef.current.updateRows([row])`.
2. Read `gridFormulaLookupSelector(apiRef)`. If the edited cell is an error,
   restore the previous rows and refuse.
3. For every formula cell: if its result is an error, refuse; if the (rounded)
   value differs from the row's stored value (`budgetValue`), write the new
   value into the row (`updateRows`; this also refreshes Monthly and the function
   registry signature) and remember the change.
4. Wait for the function-registry effect, repeat 3 until a pass changes nothing
   (cap 10).
5. PATCH the edited row and every changed row.

It is "re-evaluate everything and compare with stored values", which uses MUI's
own dependency graph for ordering (chains: editing Rent changed Internet via
Monthly, and Groceries, and the range cell, in one pass:
`Internet 130, Groceries 130, Emergency Fund 1430`). The graph itself is not
public (`caches.formula.dependents` is private), so there is no "who depends on
X" API, but it isn't needed.

- **Sidebar:** `sidebarSave` PATCHes category 1 (Avg Paycheque or Frequency),
  updates the `paychequeRef`/state (which changes the registry signature) and
  runs the same loop: Avg Paycheque 2100 to 2500 saved `Dining Out 541.67`
  (`=INCOME()/10`, was 455) and `Old Hobby 119.05` (`=PAYCHECK()/21`, was 100),
  and a frequency change saved `Dining Out 20.83`. The loop needs the same wait
  for the registry effect.
- **Other events that need it** (found by the probes): changing a frequency
  (`timeOpID`), moving an envelope to another group (`GROUP` and ranges), hiding
  (if `GROUP` ignores hidden ones), adding and deleting envelopes, renaming a
  group. After a delete or a move, the grid showed values different from the
  stored ones until something recalculated.
- **Drift check on load:** compare the loaded evaluated values with the stored
  `categoryBudget` of every formula row and show a "recalculate" prompt or save
  quietly. (Reload showed e.g. `1430` evaluated against `1320` stored.)
- **Rounding:** compare and store `Math.round(v * 100) / 100`. Without it every
  pass found a "change" for `14.6787`, `541.667`, and the database rounds anyway.
- The loop saved changed rows one PATCH each in the prototype. The real request
  is one bulk PATCH (10).

## 7. Cycles and errors

What the grid shows (view mode): the error code replaces the value, bypassing
the currency formatter (`#REF!`). Messages are on the result object
(`{ type: "error", code: "#CYCLE!", message: "The formula is part of a circular
reference." }`).

Observed refusals (edit then thrown from `processRowUpdate`, rows restored):

| Typed | Result code |
| --- | --- |
| `=REF(COLUMN("categoryBudget"), ROW(5))` in Rent where Groceries refers to Rent | `#CYCLE!` |
| `=1/0` | `#DIV/0!` |
| `=REF(COLUMN("categoryBudget"), ROW(999))` | `#REF!` ("The row with id "999" does not exist.") |
| `=1+` | `#ERROR!` ("Unexpected end of formula.") |
| `=SUM(COLUMN_VALUES("budgetValue"))` | `#REF!` (unknown field) |

- Refusing is done by `throw new Error("Formula error #CYCLE!")` in
  `processRowUpdate`: the grid keeps the row in edit mode and
  `StripedDataGrid`'s `onProcessRowUpdateError` shows the message in a snackbar
  (the prototype's snackbar appeared twice in the DOM, a duplicated `alert` node,
  one visible). The red cell outline used for invalid amounts cannot be driven
  from `preProcessEditCellProps`, since MUI bypasses it for `=` values; it could
  be set from our edit cell by calling `setEditCellValue` with `error: true`
  after a failed save (not tested).
- A cycle is only found for the **just-typed** formula because MUI evaluates
  cycle members to `#CYCLE!` (the lookup shows the error on the edited cell and
  its group). Cycles through custom functions are not seen (5).
- **Existing errors stay in stored data** (e.g. after deleting a referenced
  envelope): error cells keep their last stored value, as the plan says. The
  loop should skip error rows when diffing (not refuse) except for the row being
  saved, otherwise one broken formula blocks every other budget edit. The
  prototype refuses, which was too strict after the delete probe.

## 8. Budget Config layout

- Group headers are real rows (`header: true`), not row grouping. They count in
  positions and A1 numbers, move with sorting, and are not editable except the
  name. `isCellEditable` already blocks the budget cell of a header row.
- With `formulaA1Notation` the grid adds a leftmost row-number column (pinned)
  and letters in the header: `A Envelope | B Budget | C Frequency | D Monthly |
  E Category Group | F Hidden | (actions)`. Row numbers run `1..10` including the
  three group headers (Housing is 1, Rent 2, Internet 3, ...). It looks like a
  spreadsheet and takes ~40px. It changes the ARIA snapshot and all Budget Config
  screenshots, and `row(page, name)` helpers in the tests.
- Console: no warnings or errors from MUI or React in any probe (only the
  missing-license message and, from my bugs, the 500s).
- Other prerequisites seen: `getRowId` (see below), memoized `columns`,
  `Add Envelope` inserts into `catGroupID` 2 by position (existing quirk) and the
  temporary ID of a new row (`new<N>`) differs from the ID after the POST
  (`categoryID`): the grid must replace the row after the save (delete +
  insert with `updateRows`) because MUI does not allow `getRowId` to change.
- The loader's `row.id = index` (also the Dashboard's) makes every `REF` break on
  the next add/remove. A formula engine needs the stable IDs in `getRowId`.

## 9. The Dashboard

Today (`Dashboard/index.js`, `Dashboard.jsx`): rows come from the `Dashboard`
SQL view (`Envelope`, `Balance`, `Activity`, `Total Budgeted`, `catGroupID`,
`categoryID`), have `id = index`, group headers are spliced in, there is no
`categoryBudget` or `timeOpID` in the data (KNOWN_ISSUES) and no Monthly column.
I did not run formulas there (the data it would need is not loaded); this part is
analysis from the engine's behaviour in Budget Config.

- **The same engine can evaluate the same stored formulas** if the Dashboard grid
  has what `REF(COLUMN("categoryBudget"), ROW(id))` and
  `REF(COLUMN("monthlyBudget"), ROW(id))` resolve against: a `categoryBudget`
  column (the `allowFormulas` one), a `monthlyBudget` column (can be hidden, with
  the same `valueGetter`), `getRowId` = `categoryID` (headers `g<catGroupID>`) and
  the same `formulaFunctions` (so `PAYCHECK`, `INCOME`, `GROUP`, defined once in a
  shared module). It then needs the backend to return `categoryBudget`,
  `timeOpID` and `categoryBudgetFormula` for every envelope.
- **Constraints:** formulas that use `RANGE_REF`/A1 ranges can't be shared (view
  positions differ between grids); that is another reason to disallow them. Rows
  the Dashboard doesn't show (hidden envelopes, month filter) would give `#REF!`
  for a `REF` into them; load all envelopes (hidden included) into the Dashboard
  grid, hidden by a filter if needed.
- **Outside a grid:** the engine (`engine/index`) is not importable: the package
  `exports` map only has `.`, `./formula` (just the feature, `FormulaBar`,
  `GridComputedColumnsPanel`, `GRID_FORMULA_FUNCTIONS`) and a few others, and
  states the engine is "deliberately not re-exported". A headless evaluation
  would need a hidden `DataGridPremium` instance. Not recommended.
- **Recommendation:** put the "formula grid" behaviour in one hook,
  `useBudgetFormulas(apiRef, { rows, timeOptions, paycheque })`, returning the
  `formulaFunctions`, `columns` fragments (budget and monthly), `getRowId`, and a
  `recalculateAndSave(editedRow?)` function, and use it in both Budget Config and
  the Dashboard. If the Dashboard's column is not edited (read-only), it only
  needs the stored value.

## 10. Implementation plan

### Backend

- Migration `008-categoryBudgetFormula.sql`: `ALTER TABLE category ADD COLUMN
  categoryBudgetFormula VARCHAR(500) NULL AFTER categoryBudget;` plus
  `schemaVersion` bump and the usual test fixtures. Add it to the category views
  (`createViews.sql`; the Dashboard view should expose `categoryBudget`,
  `timeOpID`, `categoryBudgetFormula`).
- `PATCH /category/budgets` (new, bulk): body `{ budgets: [{ categoryID,
  categoryBudget, categoryBudgetFormula }, ...] }`. Validate each entry
  (`parseId`, a finite number with two decimals, a formula that is `null` or a
  string starting with `=` and at most 500 characters, at most N entries); run
  all the `tableUpdate`s in one `transactionWrapper` (SSE events are sent on
  commit and dropped on rollback); return the saved entries.
- `POST/PATCH /category` accept `categoryBudgetFormula` (undo/restore paths) and
  never touch `categoryBudget` rules otherwise. The backend never evaluates.
- Delete: add a lookup of the formulas that mention the deleted ID (a `LIKE
  '%ROW(<id>)%'` check on `categoryBudgetFormula`, same ID in strings `ROW("<id>")`
  if needed) so the delete dialog can list them (plan rule 5).

### Frontend

- `src/utils/budgetFormulas.js` (shared): `roundCents`, `isFormula`,
  `findDependents`/`recalculate(apiRef)` (the loop from 6, with cap and the
  registry wait), `buildFormulaFunctions({ getRows, getPaycheque, getLengths })`
  (`PAYCHECK`, `INCOME`, `GROUP`, plus an ID-list function), `validateSource(source)`
  (reject `RANGE_REF`, `COLUMN_VALUES`, A1 range text, unknown functions).
- `Hooks/useBudgetFormulas.js`: the hook of 9.
- Budget Config: `getRowId`, memoized `columns`, `allowFormulas` on Budget,
  `formulaFeature` and `formulaFunctions` props, `sortable: false` on Budget, the
  Monthly `valueGetter` change, the grid owns its rows (`useState` once, then
  `updateRows`/`useSSEvents`, as in the other grids), row IDs replaced after a
  POST, `CurrencyEditCell` `formulaMode` (and keep the `=` calculator for the
  other grids), error cells show the code in Monthly too.
- Row model: `categoryBudget` holds the formula (when there is one) else the
  number; keep the stored number in a hidden field (`categoryBudgetValue`).
  Build rows from the loader that way and strip it in the PATCH body.
- Save flow (`processRowUpdate`): `updateRows` the edit, run `recalculate`, on
  error restore and throw, else send one bulk PATCH with the edited row and every
  changed one, then `history.recordSteps(...)`. Run the same function after
  frequency and group changes, deletes, adds and the sidebar's Avg Paycheque and
  Frequency (the sidebar's `apiCallUpdateCategory` becomes a wrapper), and once
  after load for the drift check.
- Undo as one step: the existing `useGridRowHistory` records one row's changed
  fields. A formula edit changes several rows. Add a "batch edited" event in
  `MuiX/gridHistory.js` (like the existing `historyRowsCreated`), storing
  `[{ id, from: {categoryBudget, categoryBudgetFormula}, to }]`; undo/redo apply
  every row with one bulk PATCH and `updateRows`, with the current validation
  (every field still has the step's value). In the prototype I only recorded the
  edited row: undoing Rent left Internet/Groceries at the old dependent values and
  their Monthly stale (see 3), so single-row steps are not enough.
- SSE: the bulk PATCH sends one event per row through `tableUpdate`
  (`categoryBudgetFormula` is part of each). `useSSEvents` merges them; each
  receiving tab should not recalculate (the sender already saved the dependents);
  it should re-apply the rows with `updateRows` so the grid's formula pass runs on
  the new stored formulas.
- Dashboard: as in 9, once the view returns the budget; the editable budget
  cell edits the formula like Budget Config through the same hook.
- Tests (`specs/interactions.spec.js`, tag `@settings`): typing a formula and its
  value; formula survives a reload and sort; editing a referenced budget saves
  the dependents (assert via `GET category`); circular/`#DIV/0!` refusals; delete
  warning; undo/redo as one step; sidebar paycheque recalculation; A1 off keeps
  the existing snapshots (use the row-name helper that tolerates row numbers if
  A1 is turned on). Add `categoryBudgetFormula` rows to `seed.sql`. Re-record
  Budget Config snapshots.

### Effort

About 4 to 5 days (the plan said 2): migration, bulk endpoint and tests 0.5;
hook and shared evaluate/diff/save loop with the registry wait, the editor
changes and `getRowId`/new-row handling 1.5; batch undo step 0.5 to 1; sidebar,
delete warning, drift check 0.5; Dashboard (needs the view change) 0.5 to 1;
tests and snapshots 0.5 to 1.

### Risks

- **Editor:** our custom editor shows canonical `REF(COLUMN(...), ROW(4))` text
  and no autocomplete or highlight; MUI's editor needs a `=`-start that did not
  work in row mode on a number column. A half-day spike should try `editMode="cell"`
  or a `string` column before accepting the custom editor. A good middle ground is
  our own small helper showing the target row name next to the `ROW(id)`.
- **Custom function recalculation is by identity and late.** The loop must wait
  for a render commit; flaky timing is the main implementation risk. Alternative:
  evaluate `GROUP`/`PAYCHECK`/`INCOME` dependents in our own code (one regex over
  the stored sources to find formulas that call them) and always re-save those
  rows, ignoring MUI's trigger.
- **Cycles through functions** are not detected by MUI (cap + static check).
- **Per-save cost:** each save re-evaluates the whole grid (not measured; the grid has
  tens of rows, so it should be fine).
- **Position-dependent formulas** if the user manages to enter a range
  (clipboard paste, A1 typing in the MUI editor): validate on save and on paste.
- **Stored vs displayed drift:** MUI evaluates on load, so a grid can show a
  value the database does not hold until a save runs. A drift check on load is
  needed; Got Paid (SQL) always reads the stored number.
- **MUI 9.17 formula feature is new** (a `featureDependencies` API, internals
  not exported). Pin the version and re-run the probes on upgrades.
- Premium license (the formula feature is Premium).
- The prototype does not pass `yarn lint` (6 errors): refs written during render
  (`dataRef`, `handlersRef`, `paychequeRef`, `lengthRef`; the real version should
  update them in an effect or use a store the functions read), an unused
  variable, and debugging helpers. Not meant to be merged.

## User feedback (2026-11-08)

Tried by the user on the prototype; liked in concept, but needs work before
it is built. Parked here; pick up from this branch.

- Referencing another cell by clicking it (the highlight) didn't work.
- The formula box should grow while typing, like MUI's multiline cell editor.
- Show the result live while the formula is being written.
- Click the income (Budget Config's sidebar) to reference it, as with a cell.
