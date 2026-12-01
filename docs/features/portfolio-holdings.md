# How each holding is doing

**Status: built in v2.38.0 (2026-12-01).** How it works now is in AGENTS.md ("Portfolio", "Holdings"); this is the plan with the decisions and what changed while building it.

The Portfolio page shows each account over time, but not each holding: you
can see that the TFSA is up, not whether that's XEQT or AAPL. This adds a
view of one holding, with its own chart and figures, and a "by holding" mode
for the page's Value chart.

## Decided (2026-12-01)

- **Both:** a holding view, opened from the holding, and a "by holding" mode
  on the main Value chart.
- **The holding's chart:** its value in CAD and what was invested in it (its
  cost), so the gap between the lines is the gain, with a marker on each buy
  and sell. Dragging across it shows the change over the span, like the
  main chart.
- **Several accounts:** a security held in more than one account is one
  holding while the page shows All accounts (the accounts added together),
  and only that account's when one is picked, like the rest of the page.
- **The open questions (answered):** holdings sold to zero are listed under
  the holdings as "Sold"; `get_holding` is built now; "by holding" shows the
  six largest and "Other" (the user wasn't sure what was meant; the
  recommended answer was taken, and it is one constant, `CHART_HOLDINGS`).

## As built

- The snapshot lists sold holdings in their own `soldHoldings` (not in
  `holdings` with 0 shares), so the grid, the donut, the totals and
  `get_portfolio` are unchanged.
- `holding-history` also answers each day's `cash` (booked and pending), the
  "by holding" chart's last series.
- The trade marks are SVG triangles drawn with the chart's scales, each with
  a MUI `Tooltip`, rather than a scatter series: a scatter needs the item
  tooltip while the lines use the axis tooltip.
- A holding's "Today" and the figures are the snapshot's rows added up in
  the browser (`holdingSummary`); only the chart needs the new endpoint.
- `read_screen` doesn't read the holding's figures; the page line names the
  holding and the model calls `get_holding`.
- The phone's new-activity dialog in a holding view doesn't start with the
  security (the inline grid's new row does).

## What the ledger can already tell

`utils/portfolio.js` replays each account's activities in order and values
them. For every day of the main chart it already works out each position's
shares, its CAD cost (`cadCost`: what was paid, less the cost of what was
sold) and its value (`holdingOf`); it then keeps only the account's total.
So a holding's history is mostly a matter of keeping what's computed. Two
things it doesn't track per security yet: **realized gains** and
**dividends** are kept per account and year (`ledger.realized`,
`ledger.dividends`); per holding they need a split by security too (a sale
and a dividend both carry their `securityID`).

## Phase 1: the numbers (backend, about a day)

- **`holdingHistory(activities, accountIDs, dates, market)`** in
  `utils/portfolio.js`, beside `valueHistory` and sharing its one-pass walk:
  for each date, per security, `{ value, cost, shares }` added up over the
  given accounts. `value` is null when any part is (no price or USD rate),
  as everywhere else; a security not held that day is absent. Unit tests:
  the holdings plus cash add up to `valueHistory`'s account values on the
  same days; a split doesn't jump the value or the cost; a sale lowers the
  cost by the average cost of the shares sold.
- **Per-security realized gains and dividends:** the ledger keeps them by
  security as well as by year (`realizedBySecurity`, `dividendsBySecurity`),
  and the snapshot's holdings carry them, including holdings sold to zero,
  which the snapshot lists with 0 shares so their realized gain can be
  seen (question 1).
- **`GET /api/portfolio/holding-history?date=&account=`**: daily
  `{ date, value<ID>, cost<ID> }` per security for the shown accounts (all,
  or one), over the same five years as the main chart. Fetched only when a
  holding view opens or the chart switches to "by holding", so the page's
  snapshot stays as it is. About 15,000 numbers for 8 holdings over 5 years
  (tens of KB compressed).

## Phase 2: the holding view (about a day and a half)

- **Opening it:** a click on a holding's row in the Holdings table (its
  symbol becomes a link), a tap on its card on the phone, or a click on its
  slice of the Allocation donut. The address gets `?holding=<securityID>`
  (beside `account`), so Back returns to the page and a link can be shared.
  The Cash row isn't a holding.
- **The view** replaces the page's charts and tabs (same page, no new
  route), under a back arrow "All holdings":
  - **Its title:** the symbol and name, the account picker as now (All
    accounts or one).
  - **Its figures,** as the page's stat cards: value, shares, average cost
    and price (in its own currency), today's change, unrealized gain ($ and
    %), realized gain, dividends, and total return (all three together),
    and since when it's held.
  - **Its chart** (`HoldingChart.jsx`): two lines over the page's time
    ranges, Value and Invested, the area between them tinted green where
    value is above, red where below; a marker on each buy (up) and sale
    (down), whose tooltip says the date, shares, price and account. MUI X
    Charts' composition draws the markers as a scatter series on the same
    time axis; how well that reads is the first thing to check, with
    reference lines at the trades as the fallback. The brush shows the
    change over a dragged span (`spanChange`, counting buys and sales in
    the span as money in and out, as the main chart counts deposits).
  - **Its activities:** the Activity grid below, filtered to the security
    (a second filter beside the page's account filter), so trades can be
    edited there.
- **Phones:** the same view, one column; the chart 220px high.
- **The assistant:** the page line says which holding is open
  (`pageContext.js`), and `read_screen` reads its figures.

## Phase 3: "by holding" on the main chart (half a day)

- A toggle beside Stacked and Lines: **By account** (as now) or **By
  holding**, saved like the chart's other switches (`useSavedSetting`).
- By holding it draws each security (stacked or as lines, as chosen) from
  `holding-history`, with cash as one more series, so stacked it adds up to
  the same total. Each holding keeps the colour of its slice in the
  Allocation donut.
- Its legend items open the holding view.

## Tests

- Unit: `holdingHistory` (above), the per-security realized gains and
  dividends, the stats' arithmetic (`portfolioData.js`), the address
  handling.
- API: `holding-history`'s answer for the seed (XEQT in two accounts added
  together, one account alone), and its refusals (a bad date, an unknown
  account).
- Pages: opening XEQT from the table, the donut and a phone card; the
  figures; Back; the "by holding" toggle; screenshots on the three
  screens (cover, inner, desktop).

## Effort

| Phase | What | Effort |
| ----- | ---- | ------ |
| 1 | Holding history, per-holding realized gains and dividends, the endpoint | 1 day |
| 2 | The holding view: figures, chart with Invested and trade markers, its activities | 1.5 days |
| 3 | "By holding" on the main chart | 0.5 day |

About 3 days.

## Open questions (answered above)

1. **Holdings sold to zero:** listed under the holdings as "Sold" (their
   realized gain and dividends, a view with their chart up to the sale), or
   left out as today?
2. **The assistant:** a read tool for one holding's figures and monthly
   history now (`get_holding`, about an hour; "how is XEQT doing?" then
   answers with numbers, and pairs with web search for the news), or later?
3. **Main chart's "by holding" with many holdings:** the top 6 by value and
   the rest as "Other" (recommended; more lines don't read), or every
   holding?
