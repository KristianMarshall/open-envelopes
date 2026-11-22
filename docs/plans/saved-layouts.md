# Saved table and chart layouts

**Status: phases 1 to 5 built on `feature/saved-layouts` (2026-11-22), not merged yet. How it works is in `AGENTS.md`, "Saved layouts". The Settings > Accounts and "Later" sections are not part of that work.**

Tables and charts remember how you arranged them, on each device. Good
defaults stay, and you can put any of it back from Settings. The same plan
covers two small Settings > Accounts changes.

## Decisions

- **A table remembers its columns only:** widths, order, hidden columns and
  pinned columns. Filters, sorting and grouping start clean, so a forgotten
  filter can't quietly hide transactions and make a total look wrong.
- **Saved per device,** in `localStorage`. The desktop and the Fold each keep
  their own, with no database table and no API.
- **Only what you changed is stored.** A column you never touched follows the
  app's default, so a later default or a new column still reaches you.
- **Reset is in Settings > Display:** a list of the tables and charts, ticked
  to choose which go back to their defaults.
- **Charts remember their switches:** stacked, legend, and the Portfolio's
  lines/stacked and range. A shared link wins (`?stack=true`), then the saved
  choice, then the default. Dates and selected envelopes are not saved.

## Adding to it later

The design goal is that a new table or switch takes two lines.

**A new table:** a line in the registry and one prop:

```js
// SavedLayouts/registry.js
{ id: "vendors", label: "Vendors" },
```

```jsx
<StripedDataGrid layoutId="vendors" ... />
```

**A new chart switch:** a registry line, and `useSavedSetting` for `useState`:

```js
const [stacked, setStacked] = useSavedSetting("netWorthChart", "stacked", true);
```

The registry is what Settings lists, so a new entry appears there by itself.

## Modules

All in `eb-frontend/src/SavedLayouts/`, each small with one job:

| File                     | Job                                                                                             |
| ------------------------ | ----------------------------------------------------------------------------------------------- |
| `registry.js`            | The list of saved views: `{ id, label }`                                                        |
| `storage.js`             | Read, write, remove and list under `savedLayout:v1:<id>`. Never throws (private windows, full storage), and bad JSON reads as nothing |
| `gridLayout.js`          | Pure, unit-tested: `applyLayout(saved, columns, initialState)` and the changes to store         |
| `useSavedGridLayout.js`  | Used only by `StripedDataGrid`: restores at mount, saves on change (debounced)                  |
| `autoColumns.js`         | `setAutoColumnVisibility(apiRef, field, visible)`, for columns the app shows or hides itself    |
| `useSavedSetting.js`     | `useState` that remembers, for chart switches                                                   |
| `SavedLayoutsSection.jsx`| The Settings > Display list and its Reset button                                                |

What is stored for a table:

```json
{
  "order": ["transactionDate", "categoryID", "transactionAmt"],
  "widths": { "transactionMemo": 260 },
  "hidden": { "transactionPending": true },
  "pinned": { "left": ["transactionDate"], "right": [] }
}
```

The `v1` in the key is the escape hatch: a future format that can't read the
old one moves to `v2`, and everyone is back on the defaults.

## The rules that keep it from breaking

Found by reading the grids and MUI's source:

1. **A change is saved only if the user made it.** This is the main trap,
   because the app and MUI change columns by themselves:
   - **Order:** MUI publishes `columnOrderChange` only for a drag. The
     assistant's column moves use `columnIndexChange`, so they aren't saved.
   - **Width:** `columnWidthChange` (a drag or an auto-size). The app doesn't
     set widths itself.
   - **Hidden:** MUI gives no reason with the change, so the app's own changes
     go through `setAutoColumnVisibility`, and anything else counts as the
     user's. Those are the grouped column on Transactions, and on the Activity
     grid the Account column and the optional columns.
   - **Nothing is saved** in list view or while pivoting.
2. **Your choice beats the app's automatic one.** If you hide "Broker fill
   amount", it stays hidden even when a row has a value. A column you never
   touched keeps showing and hiding by itself.
3. **Saved layouts survive app updates.** A saved column that no longer exists
   is dropped. A new column appears at its default place, after the column it
   follows by default. The grid's own columns (checkbox, grouping, Budget
   Config's row numbers) are never saved or moved.
4. **A column that can't be hidden stays shown** (`hideable: false`).
5. **The table's width follows.** `StripedDataGrid` caps its width at the sum
   of the columns' default widths, so it must use saved and resized widths, or
   a widened column would scroll instead of growing the table.
6. **Budget Config's formulas are safe:** they refer to rows and to the Budget
   column's field, not its position, but the A1 letters follow the visible
   order. Moving a column changes the letter shown, not what a formula means.
   To check in phase 2.

## Phases and effort

1. **Core, on Vendors and Transactions** (about half a day): the modules, the
   unit tests for `applyLayout`, `StripedDataGrid`'s `layoutId` and width.
   First confirm that MUI calls the visibility callback at once (what
   `setAutoColumnVisibility` relies on) and what the charts panel does to
   column visibility.
2. **The other tables** (about 2 hours): Dashboard, Envelope Transfer, Net
   Worth, Budget Config, Accounts, and the Portfolio's Holdings and Activity,
   which have the automatic columns.
3. **Chart switches** (about 1 hour): Account Reports, Net Worth, Portfolio.
4. **Reset in Settings > Display** (about 1 to 2 hours): ticks per view, only
   those with something saved are enabled, one confirm.
5. **Tests:** one e2e test per rule above that needs a page, tagged
   `@saved-layouts`: resize, move and hide survive a reload; the assistant's
   and grouping's changes aren't saved; a new default reaches a saved table;
   a chosen view resets and the others don't.

Not covered: another open tab doesn't pick up a change until it reloads, and
it can write its own layout over a reset done elsewhere.

## Settings > Accounts (separate, small)

- **The Investment box moves beside Hidden.**
- **A starting balance on a new investment account** (about 2 hours): the
  amount becomes an ordinary **Deposit** activity dated today, visible and
  editable in the Portfolio.
  - `POST /api/portfolio/accounts` takes `startingBalance` and inserts the
    account and the deposit in one transaction.
  - A restore (undo, redo: a `POST` with the ID of a deleted account) ignores
    it, or redo would deposit the money twice.
  - After saving, the cell is read-only with a tooltip saying to edit the
    deposit in the Portfolio. Shares already held are still entered as buys,
    since a plain number has no shares or cost.

## Later, its own feature

**Budget to Portfolio transfers** don't exist yet: the Portfolio plan left
them out of v1 ("No budget transaction link"), to revisit once the balances
match Questrade. A transfer entered once in the budget would appear as cash in
the Portfolio. A starting deposit doesn't get in its way.
