# Portfolio tracker

**Status: planning** (2026-11-22). Decisions below are agreed; the mock-up
comes before any building.

Goal: track investment accounts (TFSA, RRSP, non-registered, ...) from their
trades and cash, value them with market prices fetched automatically, and let
that value fill Net Worth so it no longer has to be typed in by hand.

## Agreed (2026-11-22)

1. **A trade log.** Each account's history is a list of activities: buy,
   sell, deposit, withdrawal and dividend. Holdings, cost, gains and value
   over time are all worked out from it.
2. **Cash per account, in CAD.** Deposits, withdrawals, dividends and trades
   move the account's cash, so an account's total (holdings + cash) matches
   the broker's statement.
3. **CAD and USD, the way the user's current app does it.** A trade is
   typed in the security's own currency (a USD stock's price in USD), with an
   exchange rate to CAD that is filled in from the trade date's USD/CAD close
   and can be overridden. The trade's cash effect and its cost are in CAD at
   that rate, so there is no USD cash and no conversion type. Everything that
   adds up (totals, gain and loss, today's change, charts, Net Worth) is in
   CAD; what belongs to one security (its price, the average cost per share)
   shows in its own currency. Holdings are valued at the day's rate.
4. **Prices from Yahoo** through `yahoo-finance2` (MIT, 4.0.6, needs
   Node 22 or newer; a new backend dependency, OK'd). No key. It is an
   unofficial API, so every price is stored and the app keeps working on the
   stored ones when Yahoo fails; a price can also be typed in by hand.
5. **Daily closes are stored** per security (and the USD/CAD rate per day),
   backfilled from the first activity's date when a security is first used and
   topped up when the page opens. Charts, gains and Net Worth read the
   stored prices, never Yahoo directly.
6. **It fills Net Worth.** A portfolio account can be linked to a Net Worth
   item; the app then writes that item's entries (see "Net Worth link").
7. **Deposits and withdrawals are linked to the budget, both ways**
   (2026-11-22). Money into an investment account is one transaction in a
   budget account, spent from an envelope (e.g. Investing), and a deposit in
   the portfolio; entering either side records the other, and editing or
   deleting one changes both (see "Budget link"). The portfolio's value
   itself isn't tied to an envelope.
8. **Its own page,** "Portfolio", in the left menu next to Net Worth.
9. **Investment accounts in the Accounts panel,** in their own "Investments"
   section under the budget accounts, with each account's value; not budget
   money, so not part of Available to Budget. A click opens Portfolio filtered
   to that account.
10. **Set up in Settings > Accounts,** a second section "Investment
    accounts" (add, rename, hide, link to a Net Worth item); the Portfolio
    page's gear opens it.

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
  `activityFee` DECIMAL(10,2) (in the security's currency),
  `activityRateToCad` DECIMAL(12,6) (1 for a CAD security; for USD the trade
  date's close unless typed over), `activityAmount` DECIMAL(12,2) (the cash
  effect in CAD, signed), `activityMemo`. For a buy or sell the amount is
  worked out ((quantity × price ± fee) × rate) and stored, so the cash balance
  is a plain sum.
- `netWorth.portfolioAccountID` (nullable FK): marks the entries the
  portfolio wrote (see below).
- `transaction.portfolioAccountID` (nullable FK) and
  `portfolioActivity.transactionID` (nullable FK, unique): the two sides of a
  linked deposit or withdrawal (see "Budget link").

All writes go through `tableInsert`/`tableUpdate`/`tableDelete` with a column
map and `<thing>FromBody`, so SSE, undo resources and the assistant work the
usual way. `portfolioActivity` gets an undo resource, bulk delete
(`tableDeleteMany`) and `POST` with an old ID for restores, like
`categoryTransfer`.

## Calculations

One pure, unit-tested module (`eb-backend/utils/portfolio.js`), used by the
routes and the Net Worth sync:

- **Holdings** per account and security on any date: shares, average cost
  (adjusted cost base in CAD: buys add (quantity × price + fee) × the trade's
  rate, sells take shares out at the average cost), also shown per share in
  the security's currency; market value in CAD at the day's rate; unrealized
  gain in CAD.
- **Realized gain** of each sell (proceeds − fee − shares × average cost) and
  **dividends**, per year.
- **Cash** per account (CAD): the sum of `activityAmount`.
- **Account value** on a date = holdings at that day's close (or the last one
  before it) × that day's USD/CAD rate + cash.
- Money is rounded to cents only for display and stored values; quantities
  keep 6 decimals (fractional shares, DRIP).

## Prices (`eb-backend/Services/prices.service.js`)

- The only module that imports `yahoo-finance2`. `search(text)` for the
  symbol picker, `quote(symbols)` for today, `history(symbol, from)` (its
  `chart()`) for daily closes, the same for `USDCAD=X`.
- When the page opens, `GET /api/portfolio` tops up prices older than about
  an hour (today's quote) and missing days (history), then answers; Yahoo's
  failure is logged and the answer says which prices are stale, which the page
  shows as a small warning. A refresh button forces it.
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
- Written when activities or prices change, and when Portfolio or Net Worth
  opens after a month end (that's when the month's closing prices are
  fetched), in one `transactionWrapper`, so other tabs get SSE events.
- On Net Worth these entries are read-only (a lock icon and "From Portfolio")
  and aren't part of undo. Manual entries of the item dated before the first
  activity stay as they are; manual ones after it are replaced when the item
  is linked (the link dialog says how many).
- Unlinking keeps the written entries as ordinary manual ones.

## Budget link

- **From the Portfolio page:** a deposit or withdrawal row (and its phone
  dialog) has "From budget account" and "Envelope"; filled in, saving makes
  the transaction too (amount negated, same date, memo "Deposit to TFSA"),
  in one `transactionWrapper`. Left empty, the deposit stands alone (money
  that didn't come through the budget, e.g. an employer's RRSP match).
- **From Transactions:** the Vendor cell's list gets an "Investment accounts"
  group; picking TFSA marks the transaction as a transfer to it
  (`transaction.portfolioAccountID`, no vendor) and saving makes the deposit
  (or the withdrawal, for money coming back). Same on the phone dialog.
- **Kept in step:** editing the date, the amount or the account on either side
  updates the other in the same request; deleting either deletes both. One
  route function does each so the two can't drift, and the assistant's tools
  get the same behaviour for free. Undo: one step with its own kind
  (`linkedTransfer` on the transaction resource: it restores or removes both
  rows), and `touches` names both rows so another tab's change drops it.
- A linked deposit's amount and date are edited like any other; its type
  (deposit or withdrawal) follows the sign.

## Screens

- **Portfolio page:** summary at the top (total value in CAD, change today,
  total gain, dividends this year) with an account filter; a value-over-time
  chart (stacked by account) and an allocation donut (by holding); the
  holdings grid (symbol, name, account, shares, average cost, price, value,
  gain $ and %); the activity grid (date, account, type, symbol, shares,
  price, fee, amount, memo), editable inline with undo, bulk delete and SSE.
  Phones (below 600px): cards and a full-screen dialog, as on the other grids.
- **Settings > Accounts, "Investment accounts"** (a second grid under the
  budget accounts): add, rename, hide an account, link it to a Net Worth
  item. The Portfolio page's gear links there.
- **Accounts panel:** an "Investments" section under the budget accounts,
  each account's value (holdings + cash) and a total.
- **Holdings** shows a Cash row per account, last, so the grid's total is the
  accounts' total value (mock-up, 2026-11-22).
- **Symbol picker:** an autocomplete in the activity's Symbol cell that
  searches Yahoo; picking one adds the security and backfills its prices.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Migration, tables, column maps, routes for accounts and activities (CRUD, bulk delete, restore by ID), `utils/portfolio.js` with unit tests, API tests | Opus | 1.5 days |
| 2 | `prices.service.js`, backfill and top-up, USD/CAD, search, manual prices, `PRICE_SOURCE=mock` | Opus | 1 day |
| 3 | Portfolio page from the mock-up (branch `portfolio-mockup`): real loader, undo resource, symbol picker on the search API, phone dialog; Settings > Accounts section; Accounts panel section | Sonnet | 2.5 days |
| 4 | Net Worth link: sync, read-only entries on Net Worth, link setting | Opus | 1 day |
| 5 | Budget link: the two FKs, linked save/edit/delete in both routes, the Vendor cell's investment group, the deposit row's budget fields, the `linkedTransfer` undo kind, assistant tools | Opus | 1.5 to 2 days |
| 6 | E2e tests and snapshots, AGENTS.md section, user guide | orchestrator | 1 day |

About 8.5 to 9 days. Phases 1, 2, 4 and 5 are one Opus agent in sequence
(same backend files); phase 3 starts once phase 1 is merged and can run
beside 2 and 4; phase 5 needs 1 and 3.

**Out of v1:** CSV import of a broker's history, the assistant's portfolio
tools (read: holdings and value; write: activities; linked transfers come
with phase 5), tying the portfolio's value to an envelope, tax
reports (realized gains per year are shown, nothing more), USD cash held in
an account, and stock splits.

**Known gap: stock splits.** Entering a split as a sell and a buy would book a
fake gain, so it needs its own activity type (shares change, cost stays the
same). Not in v1; until then a split can't be entered correctly.

## Answered (2026-11-22)

1. **Currency conversions:** not needed; trades carry their own exchange rate
   (Agreed 3).
2. **Net Worth cadence:** month ends only.
3. **History:** a couple of years, few trades, so typing them in is fine; the
   CSV import stays out of v1.
4. **Splits:** not in v1, noted as a known gap above.
