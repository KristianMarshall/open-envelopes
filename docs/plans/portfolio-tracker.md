# Portfolio tracker

**Status: merged into `dev`** (not pushed yet). Built: every phase but
the user guide; what is left is under "Left to do" below.
The first milestone is proving the numbers against a Questrade statement,
without any link to budget transactions.

Goal: track investment accounts (TFSA, RRSP, non-registered, ...) from their
trades and cash, value them with market prices fetched automatically, and let
that value fill Net Worth so it no longer has to be typed in by hand.

## Agreed (2026-11-22)

1. **A trade log.** Each account's history is a list of activities: buy,
   sell, deposit, withdrawal and dividend. Holdings, cost, gains and value
   over time are all worked out from it.
2. **One cash balance per account, in CAD.** This fits the current Questrade
   workflow: hold USD securities, but convert proceeds back to CAD. No USD
   cash balance or home-currency setting in v1. Keep currency explicit on
   prices and amounts so another reporting currency can be considered later.
3. **Use the amounts Questrade actually booked** (changed: the amount is now
   worked out from the day's rate, and typing the booked one works out the
   rate;
   see "Entering activities" below). Enter the fill in the
   security's currency and the actual CAD debit or credit on the same
   activity. Rate and conversion details are optional; market FX can suggest
   a rate but doesn't prove a CAD cash movement. Don't add a conversion fee
   again if it's already included. Record the actual CAD booking date if it
   differs from the fill date; until then the known amount is pending cash
   and still counts. Until the CAD amount is recorded, show the account
   valuation as incomplete for the affected dates. Holdings use
   market FX for valuation; totals, gains, charts and Net Worth are in CAD.
4. **Prices from Yahoo** through `yahoo-finance2` (MIT, 4.0.6, needs
   Node 22 or newer; a new backend dependency, OK'd). No key. It is an
   unofficial API, so every price is stored and the app keeps working on the
   stored ones when Yahoo fails; a price can also be typed in by hand.
5. **Daily closes are stored** per security (and the USD/CAD rate per day),
   backfilled from the first activity's date when a security is first used and
   refreshed separately from the initial page load. Charts, gains and Net Worth
   read the stored prices, never Yahoo directly.
6. **It fills Net Worth.** A portfolio account can be linked to a Net Worth
   item; the app then writes that item's entries (see "Net Worth link").
7. **No budget transaction link in v1.** Enter contributions and withdrawals
   in Portfolio independently of any budget transaction. Revisit entering
   them once, from either side, after the Portfolio balances match Questrade.
   The portfolio's value isn't tied to an envelope.
8. **Its own page,** "Portfolio", in the left menu next to Net Worth.

## Entering activities (decided 2026-11-22, after trying the page)

Agreed 3 asked for the broker's own CAD amount on every USD trade, and for an
incomplete value until it was typed. In use that was confusing (two CAD buys
were entered with the price as their amount), so it changed:

- **The amount works itself out.** A buy's CAD amount is (shares x price +
  fee) x rate, negative; a sale's (shares x price - fee) x rate, positive.
  The rate is 1 for a CAD security; for a USD one it is the USD/CAD close on
  the activity date (or the last one in the week before), stored on the
  activity (`activityConversionRate`, CAD per USD) so it doesn't move later.
  The save fetches that close when none is saved, and is refused if it can't.
- **A typed amount works out the rest,** like a spreadsheet: whichever was
  changed last wins. Typing the broker's actual debit or credit on a USD
  trade sets its rate (|amount| / (shares x price + fee) for a buy, /
  (shares x price - fee) for a sale, to 6 places), which is the broker's own
  rate with its spread in it; on a CAD trade it sets the fee (|amount| -
  shares x price for a buy, shares x price - |amount| for a sale), and one
  that would make the fee negative is refused ("check the price"). The
  broker's fill amount replaces shares x price where given. Typing the rate
  or the fee (or nothing: the day's close) works out the amount; changing
  shares, price or the fill amount works it out again from the stored rate
  or fee. A save that sends an amount and a rate or fee lets the amount win,
  and the typed amount is stored as typed, even if the rounded rate would
  give a cent more or less. Migration 023 turned the rows typed before
  (`activityAmountManual`, migration 022, now dropped) into rates and fees.
  So every trade has an amount, and a value is incomplete only for want of a
  price or rate (or an old row not saved since).
- **The USD/CAD cell** shows how far the rate used is from the day's close
  ("+1.5%", with both rates in its tooltip); the API's rows carry that close
  as the read-only `activityMarketRate`.
- **Signs follow the type.** People type positive numbers; buys and
  withdrawals are stored negative.
- **The grid's main columns** are Date, Account, Type, Symbol, Shares,
  Price, Fee, USD/CAD, Amount (CAD) and Memo. Deposits and withdrawals use
  only the date, account, amount and memo; a dividend adds the symbol. The
  settlement (booking) date, fill time, broker fill amount and conversion
  memo are hidden columns that show when a row in view has a value. A
  broker fill amount, where given, replaces shares x price in the amount.

## First milestone: match a Questrade statement

With no budget link, enter a CAD deposit, a USD buy funded from CAD, and a
sale whose proceeds are converted back to CAD. Compare shares held and CAD
cash against the statement at the same cutoff; compare total value using the
same prices and FX rates. Use anonymized examples, not a broker connection.

The sample buy was on Nov 4 at 11:07 a.m.: 0.2582 shares at USD 135.5065,
with a broker-reported fill of USD 34.98 and no separate trade fee. Questrade
debited CAD 49.63 for USD 34.99 and showed 1 CAD = 0.7050 USD. Record the
actual fill and debit, not the order amount or a recalculated debit. Don't
deduct another 1.5% conversion fee. The USD 0.01 residual is outside v1.
Confirm the year and time zone only if needed for a dated fixture.

## Data (migrations after the formulas work's 020)

- `portfolioAccount`: `portfolioAccountID`, `portfolioAccountName` (unique),
  `netWorthCatID` (nullable FK, the linked Net Worth item, unique),
  `portfolioAccountHidden`, `portfolioAccountDeleted` (soft delete, like
  vendors and accounts).
- `security`: `securityID`, `securitySymbol` (Yahoo's symbol: `VFV.TO`,
  `AAPL`; unique), `securityName`, `securityCurrency` (`CAD` | `USD`),
  `securityType` (Yahoo's `quoteType`: equity, ETF, mutual fund),
  `securityPricesFetched` (when prices were last fetched).
- `securityPrice`: (`securityID`, `priceDate`) primary key, `priceClose`
  DECIMAL(14,4), `priceManual` flag (typed in; Yahoo never overwrites it).
- `fxRate`: (`rateCurrency`, `rateDate`) primary key, `rateToCad`
  DECIMAL(12,6). Only USD for now.
- `portfolioActivity`: `activityID`, `portfolioAccountID`, `activityDate`,
  `activityType` ENUM(`buy`, `sell`, `deposit`, `withdrawal`, `dividend`),
  `securityID` (buy, sell, dividend), `activityQuantity` DECIMAL(18,6),
  `activityPrice` DECIMAL(14,4) (per share, in the security's currency),
  `activityFee` DECIMAL(10,2) (separately charged fee in the security's
  currency), optional broker-reported fill amount in the security's currency,
  optional fill time with time zone, `activityAmount` DECIMAL(12,2) (the
  signed CAD cash movement; a trade's is worked out, or a typed one works
  out its rate or fee, see "Entering activities"), CAD booking date if
  different, `activityConversionRate` (a USD trade's rate, CAD per USD), a
  conversion memo, and `activityMemo`.
- `netWorth.portfolioAccountID` (nullable FK): marks generated rows, unique
  per portfolio account and month-end date (see "Net Worth link").

All writes go through `tableInsert`/`tableUpdate`/`tableDelete` with a column
map and `<thing>FromBody`, so SSE, undo resources and the assistant work the
usual way. `portfolioActivity` gets an undo resource, bulk delete
(`tableDeleteMany`) and `POST` with an old ID for restores, like
`categoryTransfer`.

## Calculations

One pure, unit-tested module (`eb-backend/utils/portfolio.js`), used by the
routes and the Net Worth sync:

- **Holdings** per account and security on any date: shares, the CAD cost
  basis (buys add the booked CAD debit; sells remove shares at average
  cost), market value in CAD, and unrealized gain in CAD. Apply fills in time
  order where known, with stable ordering for date-only entries.
- **Average cost** (decided 2026-11-22) is per share in the security's own
  currency, tracked from the fills: the broker's fill amount if given, else
  shares x price, plus the fee. A USD position's average is in USD and
  doesn't move with today's rate. Gains stay on the CAD cost basis.
- **Realized gain**: CAD proceeds less the CAD cost of the shares sold, on
  the trade date. Track dividends separately. Deposits and withdrawals
  aren't gains.
- **Settlement is pending, not incomplete** (decided 2026-11-22). A known
  CAD amount counts towards the account's value from its activity date, even
  when its booking date is later. **Cash** (CAD) is the amounts booked on or
  before the cutoff; **pending cash** (`pendingCash`) the known amounts
  booked later.
- **Account value** on a date = CAD market value of holdings + cash +
  pending cash. Use prices and FX rates dated on or before the cutoff. Only a
  missing CAD amount, or a missing price or FX rate, makes a value
  incomplete (null), never zero.
- **Value history** (daily, up to five years) and the Net Worth month ends
  are computed in one pass (`valueHistory`): the days are walked once,
  applying activities, prices and rates as their dates come up.
- Money is rounded to cents only for display and stored values; quantities
  keep 6 decimals (fractional shares, DRIP).

## API (`/api/portfolio`)

- `GET /portfolio?date=` (the page's snapshot: accounts with `cash`,
  `pendingCash`, `value`, `today`, `totalGain`, `dividendsThisYear`;
  `securities`, `activities`, `holdings` with `avgCost` in the security's
  currency, daily `history` as `{ date, account<ID> }`, `pricesAt`) and
  `GET /portfolio/balances?date=` (the Accounts panel: visible accounts with
  `value` and `pendingCash`). Neither contacts Yahoo.
- `GET/POST/PATCH /portfolio/accounts`, `POST /portfolio/securities`.
- `POST/PATCH/DELETE /portfolio/activity`: every write takes `today` (the
  user's local date, within a day of the server's) and syncs the linked Net
  Worth items afterwards. PATCH takes a partial row (inline editing): the
  fields it names, `null` clears one; the whole row is then checked and the
  account's ledger replayed. A trade sent without a CAD amount gets the
  worked-out one; a number sent is stored and works out the rate (USD) or
  fee (CAD). DELETE takes `{ activityID }` or
  `{ ids }` (all or nothing; a buy that a later sale needs is refused). POST
  with an unused `activityID` restores a deleted one (undo).
- `GET /portfolio/search?q=`, `POST /portfolio/refresh { date, force }`,
  `PUT /portfolio/price { securityID, priceDate, priceClose }`.
- `POST /portfolio/accounts/:id/net-worth/preview`, `PUT` and `DELETE` on
  `/portfolio/accounts/:id/net-worth` (link with the preview's `token`,
  unlink), `POST /portfolio/net-worth/sync`; all but the unlink take
  `today`.

## Prices (`eb-backend/Services/prices.service.js`)

- The only module that imports `yahoo-finance2`. `search(text)` for the
  symbol picker, `quote(symbols)` for today, `history(symbol, from)` (its
  `chart()`) for daily closes, the same for `USDCAD=X`.
- `GET /api/portfolio` returns saved values without contacting Yahoo. Show
  skeletons until that first read finishes, then refresh prices and FX
  separately without hiding those values. A refresh button retries; show
  when saved prices were observed and distinguish stale prices from missing
  inputs that make a valuation incomplete.
- Timeouts (a few seconds) and one request per symbol per refresh; symbols are
  validated (`^[A-Za-z0-9.^=-]{1,20}$`) before any call. Nothing about the
  user leaves the server, only symbols.
- `PRICE_SOURCE=mock` (the e2e backend sets it, like `ASSISTANT_PROVIDER=mock`)
  answers from fixed data, so tests make no outside calls.

## Net Worth link

- An account linked to a Net Worth item writes that item's entries: one per
  month end from its first activity, the way the user records Net Worth. The
  current month's entry appears once the month has ended. They carry
  `portfolioAccountID`. The live value is on the Portfolio page.
- Written when activities or prices change (each activity write syncs with
  the request's `today`), and when Portfolio or Net Worth opens after a month
  end (that's when the month's closing prices are fetched), in one
  `transactionWrapper` per account, so other tabs get SSE events.
- **A generated month that becomes incomplete** after an edit (say a USD
  sale's CAD amount is cleared) keeps its row as it is; the sync only writes
  months it can value, and updates the row again once the month is complete.
  The same goes for generated months before the first activity, when the
  history moves forward.
- While linked, the item can't be deleted or made a liability (the API
  refuses: unlink first).
- Preview the item and the manual entries affected before confirming. Only
  replace entries in completed months with enough data to calculate a value;
  leave earlier history, incomplete months and other items alone. If the
  preview changed, require another confirmation. Repeated sync updates the same
  month-end rows without duplicating them.
- Generated entries are read-only in the UI and API (including undo and
  assistant writes). Unlinking makes them ordinary manual entries; it doesn't
  recover old amounts replaced at link time.

## Screens

- **Portfolio page:** summary at the top (total value in CAD, change today,
  total gain, realized this year, dividends this year) with an account filter; a value-over-time
  chart (stacked by account) and an allocation donut (by holding); the
  holdings grid (symbol, name, account, shares, average cost, price, value,
  gain $ and %); the activity grid (date, account, type, symbol, shares,
  price, fee, USD/CAD, amount, memo), editable inline with undo, bulk delete
  and SSE. **Desktop edits inline** (decided 2026-11-22): the optional fields
  (settlement date, fill time, broker fill amount and conversion memo) are
  optional columns of the grid, saved with a partial PATCH.
  Phones (below 600px): cards and a full-screen dialog, as on the other grids.
  An account shows pending cash apart from booked cash.
- **Investment accounts live in Settings > Accounts** (decided 2026-11-22; they
  were a separate list below the grid, which looked odd among the tables): one
  grid lists budget accounts first, then investment accounts. An Investment
  box, set only on a new row, decides which kind Add creates (they stay two
  tables); Starting Balance is for budget accounts, the Net Worth column and a
  row action are for investment ones (link, unlink). Delete is a soft delete,
  refused while the account is linked ("Unlink it first"), and undoable. Phones
  get cards and a dialog.
- **Symbol picker:** an autocomplete in the activity's Symbol cell that
  searches Yahoo; picking one adds the security and backfills its prices.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Migration, tables, column maps, routes for accounts and activities (CRUD, bulk delete, restore by ID), `utils/portfolio.js` with unit tests, API tests | Opus | 1.5 days |
| 2 | `prices.service.js`, backfill and top-up, USD/CAD, search, manual prices, `PRICE_SOURCE=mock` | Opus | 1 day |
| 3 | Portfolio page: summary, charts, holdings and activity grids, undo resource, accounts dialog, symbol picker, phone cards and dialog | Sonnet | 2 to 2.5 days |
| 4 | Net Worth link: sync, read-only entries on Net Worth, link dialog | Opus | 1 day |
| 5 | E2e tests and snapshots, AGENTS.md section, user guide | orchestrator | 1 day |

About 6.5 to 7 days. Phases 1, 2 and 4 are one Opus agent in sequence (same
files); phase 3 starts once phase 1 is merged and can run beside 2 and 4.

**Out of v1:** CSV import of a broker's history, the assistant's tools
(read: holdings and value; write: activities), the envelope link, tax
reports (probably never: on the board's ideas only in case a user asks; realized gains per year are shown, nothing more), USD cash held in
an account, and stock splits.

**Known gap: stock splits.** Entering a split as a sell and a buy would book a
fake gain, so it needs its own activity type (shares change, cost stays the
same). Not in v1; being built as a Split activity, see
[portfolio-stock-splits.md](portfolio-stock-splits.md).

## Left to do (feedback, 2026-11-22)

Gathered from trying the page; to be built together once the feedback is in.

1. **Done.** **A typed amount works out the rest instead of showing "edited".** On a USD
   trade it sets the rate (CAD amount / (shares x price +- fee)), which is the
   broker's own rate with its conversion spread in it (the sample below: CAD
   49.63 for USD 34.99 is 1.4184, Questrade's "1 CAD = 0.7050 USD"). On a CAD
   trade it sets the fee; one below shares x price is refused ("check the
   price"). Typing the rate or the fee works out the amount, as now. The
   USD/CAD cell shows how far the rate is above the day's close ("+1.5%",
   tooltip with both rates). `activityAmountManual` goes, with a migration for
   the rows that have it. Not the fee for the spread: Fee is in USD and part
   of the per-share average cost, and commission and spread would be mixed.
2. **Done.** **Deleted investment accounts free their name,** as budget accounts do
   (renamed "X (deleted)"): a new account with the old name starts empty
   instead of bringing back the old one and its history. Undo still restores
   by ID.
3. **Done.** **Toolbar:** "Add a security" becomes the last entry of the Symbol cell's
   list (when the search finds nothing or is down), "Set a closing price" a
   row action on a holding; the toolbar keeps the account picker, Refresh and
   Settings.
4. **Done.** **Live amount in the grid:** a row being edited shows what Amount (CAD)
   works out to as the fields change (the phone dialog already does).
5. **Done** (every grid, in `StripedDataGrid`). **Escape on a new unsaved row** leaves an empty row until a reload (nothing
   is saved). Check Envelope Transfer, which adds rows the same way.
6. **Done:** "Realized this year" beside the other figures. **Realized gains per year** are worked out (`ledger.realized`) but only
   added into the account's gain; the page doesn't show them per year yet.
7. **Done.** **User guide:** a Portfolio section with screenshots, once the feature
   stops changing.
8. **Done.** **Value chart: lines or stacked.** A switch beside the 6M/1Y/ALL buttons:
   stacked areas (the total, as now) or a line per account (how the accounts
   do against each other).
9. **Done** (the change counts deposits and withdrawals in the span). **Value chart: brush.** Dragging across the chart selects a span and
   shows the change between its two dates (MUI's `brushConfig` and
   `useBrush`, like the brush demo).
10. **Done.** The sidebar shows Portfolio only once there is an investment
    account (added in Settings > Accounts).
11. **The first milestone** (the user): match a Questrade statement; try it on
   the Fold.
12. **Done (2.23.0).** Budget to Portfolio transfers: an envelope funds an
    investment account, and its transactions are the account's cash. See
    [budget-portfolio-transfers.md](../features/budget-portfolio-transfers.md).

13. **Done (2.24.0).** The assistant's tools. See
    [portfolio-tools.md](../features/assistant/portfolio-tools.md).
14. **Undo of a bulk delete** of a buy and its sale: fixed with item 13.

**Not built, and no plan yet:**

- **Stock splits.** Being built: [portfolio-stock-splits.md](portfolio-stock-splits.md).
- **USD cash held in an account.**
- **Importing a broker's CSV.** Item 13's bulk create makes it possible through
  the chat; a screen for it isn't planned.
- **Tax reports,** only if a user asks.

## Answered (2026-11-22)

1. **Currency conversions:** not needed; trades carry their own exchange rate
   (Agreed 3).
2. **Net Worth cadence:** month ends only.
3. **History:** a couple of years, few trades, so typing them in is fine; the
   CSV import stays out of v1.
4. **Splits:** not in v1, noted as a known gap above.
