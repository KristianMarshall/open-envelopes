# Formulas in Budget Config

**Status: parked** (2026-11-08). The prototype (`docs/plans/budget-config-formulas-prototype.md`, code on branch `prototype/formulas`) works; its feedback is at the end of that file. Pick up from there.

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
