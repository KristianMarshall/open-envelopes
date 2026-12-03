# Privacy mode

**Status: shipped (v2.40.0, 2026-12-03).** How it works now is in `AGENTS.md` ("Privacy mode").

One switch that hides the budget's amounts everywhere, like brokerage apps,
for using the app in public or sharing the screen. Nothing changes on the
server: it is how this device draws numbers.

## Decisions (2026-12-03)

- **Look:** a hidden amount is `$••••`, always the same width, so neither
  the number nor its size shows. Never a blur.
- **What is hidden:** dollar amounts (balances, transactions, budgets,
  transfers, Net Worth, the Portfolio's values, costs and gains), chart axis
  labels and chart tooltip amounts. **Kept:** percentages (Portfolio gains,
  day change), chart shapes, names, dates, and the green and red of an
  amount (an overspent envelope still shows red, without its amount).
- **Saved per device**, in `localStorage`, like the light/dark choice. Each
  household member's devices are separate. No migration, no API.
- **The assistant's chat is left alone** (free text can't be scanned for
  numbers reliably). The switch's help text says so.

## Defaults settled without asking (say if you disagree)

1. **Editing shows the real number.** A cell being edited, a dialog's amount
   field and the formula bar show the real value: you can't type an amount
   you can't see. Opening a dialog in public shows that one amount.
2. **Copy, paste, the fill handle, CSV and Excel export keep real numbers.**
   The grid copies a cell's `valueFormatter` text and pastes it back through
   `pastedValueParser`, so the formatter must stay real. Hiding is done by
   the cell's display (`renderCell`), not its formatter. An export is a file
   you asked for, so it holds the real numbers.
3. **Portfolio share counts are hidden too** (shares x price is the value);
   prices per share are kept (the market's, not yours).
4. **Snackbars and confirm dialogs** with an amount ("Transfer anyway?"
   with Got Paid's total) use the same hidden text.
5. **The switch:** an eye button in the top bar ("Hide amounts" / "Show
   amounts"), next to Undo and Redo, so it is one tap away in public, plus
   the same switch in Settings > Display with a line of help. On the cover
   screen (480px) the top bar is already full: there the button moves into
   the account menu (checked in phase 1's screenshots before deciding).
   *Built:* the button fits the cover screen; only below 400px (the
   360px phone size, where it cut off the top bar's title) does the switch
   move into the account menu.
6. **The assistant's tools still see real numbers** (`read_screen` reads the
   grid's formatted values, which stay real), since the chat isn't covered.

## How it works

- **`src/Privacy/privacyMode.js`** (new, small): the switch as a plain
  module store, read with `useSyncExternalStore` like `undoStack.js`:
  `isPrivate()`, `setPrivate(on)`, `usePrivacyMode()`, kept in `localStorage`
  under `privacyMode` (reads and writes in `try/catch`; off when storage
  fails). Unit-tested.
- **Formatting:** `utils/common.js` gets `formatMoney(value)`,
  `formatMoneyNoCents(value)` and `formatMoneyCompact(value)`, which return
  `HIDDEN_AMOUNT` (`$••••`) while the switch is on and the real text
  otherwise. Every place that shows money calls these instead of
  `currencyFormatter.format(...)`; `currencyFormatter` itself stays for
  values that must be real (grid `valueFormatter`s, edit fields, parsing).
  The Portfolio's `portfolioFormat.js` does the same for its CAD and USD
  amounts and share counts (not prices or percentages). The pure text
  functions (`envelopeCardText.js`, `budgetCardText.js`, `fundingSummary.js`,
  `transactionCardText.js`, ...) call `formatMoney` and so follow the switch
  without new parameters; their tests run with it off, plus one test each
  with it on.
- **Re-rendering when it flips:** a component that shows money calls
  `usePrivacyMode()` so it re-renders. Grid cells are memoized, so the money
  columns get `renderCell: MoneyCell` (`Components/CustomColumns/MoneyCell.jsx`,
  a small component that subscribes and shows `formatMoney(value)`, keeping
  the cell's class for green and red); `currencyColumn` carries it, and the
  other money columns (Portfolio, Net Worth, Dashboard, Account Reports)
  add it. Pinned and grouped rows use `renderCell` too, so totals follow.
- **Charts:** each chart's wrapper calls `usePrivacyMode()` and passes axis
  `valueFormatter`s and tooltip formatters that return `HIDDEN_AMOUNT` while
  on (Net Worth, Account Reports, the Portfolio's value and holding charts,
  the Transactions grid chart's renderer, the brush change labels). The
  assistant's `show_chart` (`ChartPartRenderer.jsx`) is part of the chat,
  so it is left alone.

## Phases and effort

About a day and a half, one agent (Opus: it touches most pages, so it can't
be split between agents without them editing the same files).

1. **The switch, the formatters and the grids** (half a day): the store,
   `formatMoney` and friends, `MoneyCell` on every money column, the top bar
   button and the Settings > Display switch. Unit tests for the store and
   the formatters.
2. **Text everywhere else** (half a day): the Accounts panel, the Dashboard
   (cards, dialogs, To Allocate), Budget Config (cards, sidebar, pay box,
   To Allocate strip), Envelope Transfer and Transactions cards, Got Paid's
   confirm and tooltip, Net Worth, Account Reports, the Portfolio (stats,
   holdings, cards, sold holdings, holding view), snackbars.
3. **Charts, tests and docs** (half a day): chart axes and tooltips; e2e
   tests; AGENTS.md ("Privacy mode"), the user guide (a short section, copied
   to the assistant's guide), this plan to `features/`.

## Tests

- Unit: the store (on, off, storage failing), `formatMoney` and friends,
  `portfolioFormat.js` with the switch on, one card-text test per function
  with it on.
- E2e (`@layout` and each page's tag), in one new describe in
  `interactions.spec.js` or `pages.spec.js`: turn it on from the top bar,
  then on the Dashboard, Transactions, Envelope Transfer, Net Worth, Account
  Reports, Budget Config and the Portfolio check that no visible text
  matches `\$\d` (outside open edit fields and the assistant), and that a
  percentage still shows on the Portfolio; reload and it is still on; turn
  it off and the numbers are back. A copy then paste on Transactions with it
  on still pastes the real amount (the fill handle and paste rely on the
  formatter staying real).
- Screenshots: the Dashboard and the Portfolio with it on, at cover, inner
  and desktop (`responsive-screens.spec.js`).

## Open questions

None left that change the work; the defaults above are the plan unless you
change one.
