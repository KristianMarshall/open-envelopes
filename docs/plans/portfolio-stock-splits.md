# Stock splits in the Portfolio

**Status: plan, waiting for answers to the open questions (2026-11-23).**
Nothing is built yet. Branch `feature/portfolio-splits`, from v2.24.0.

Goal: enter a stock split as its own activity, so the shares change, the
cost stays the same and no gain is booked. When Yahoo lists a split the
user hasn't entered, the Portfolio page and the assistant say so. Also in
this change: the assistant panel shortens a long tool error.

## Decided by the user

1. **A split is typed.** A new "Split" activity on a security in an
   account, with its ratio: 2 for 1, or a reverse split such as 1 for 10.
   The user or the assistant enters it.
2. **The Yahoo hint.** When Yahoo lists a split of a security an account
   held, and that account has no matching Split activity, the page and the
   assistant point it out. The app never adds a split by itself.
3. **Shorter tool errors in the assistant panel.** The card shows the
   error's first line; the full text is behind the expand arrow that holds
   the raw arguments.

**Out of scope:** USD cash, adding splits automatically, any other Portfolio
change.

## What the code and Yahoo do today

- **Yahoo's `close` is split-adjusted.** `prices.service.js` saves
  `chart().quotes[].close`. `yahoo-finance2` 4.0.6 passes Yahoo's
  `indicators.quote[0].close` through unchanged (`esm/src/modules/chart.js`);
  `adjclose` is a separate field. Yahoo's own help describes the two series:
  "Close" is adjusted for splits, "Adj Close" for splits and dividends
  ([Yahoo help](https://help.yahoo.com/kb/SLN28256.html),
  [notes on Yahoo's series](https://iangow.github.io/notes/published/yahoo-returns.html)).
  So a close fetched after a split is divided by the split's ratio, while
  the same day fetched before the split was the real price.
- **`events.splits` is already in every response.** `chart()` asks for
  `events: "div|split|earn"` by default and the code doesn't override it.
  Each split is `{ date, numerator, denominator, splitRatio: "4:1" }`
  (`chart.d.ts`, `ChartEventSplit`); numerator is the new shares. Only the
  splits inside the fetched range come back.
- **The saved series can already be mixed.** A top-up re-fetches the last
  7 days (`OVERLAP_DAYS`) and overwrites them. The first top-up after a
  split therefore saves the week before it divided by the ratio, while older
  days keep the real prices fetched earlier. A backfill (the first fetch of a
  security) saves every day before a split divided by the ratio.
- **Activity prices and manual prices are real.** Trades are typed as the
  broker filled them; `priceManual` closes are typed in real terms.
- **The ledger** (`utils/portfolio.js`) values a date as the shares held
  then times the newest saved close on or before it. `portfolioAt` and
  `valueHistory` share `applyActivity` and `inFillOrder`.
- **A cash activity needs an amount.** `setAmount` refuses a non-trade
  without one ("Enter the amount"), and the ledger counts an activity with
  no amount as missing (`missingAmounts`), which makes the value incomplete.
  The page's "incomplete" note also counts rows with no amount
  (`incompleteReasons` in `Portfolio.jsx`). A split must be exempt from all
  three.
- **The type is an ENUM** (`'buy', 'sell', 'deposit', 'withdrawal',
  'dividend'`, migration 021 and `setupDatabase.sql`). There are no `CHECK`
  constraints; values are checked in code (`pickColumns`).
- **The user's holdings.** AAPL split 4 for 1 on 2020-08-31 (and 7 for 1
  in 2014); XEQT.TO has not split since it was listed in 2019, as far as I
  know. Whether either falls inside the saved history depends on the first
  activity's date, which only the user can check (open question 2).

## The rule: real prices, split shares

Saved closes are the real prices of their day, and a Split activity
multiplies the shares from its date. Nothing about a past date moves when a
split happens later.

- **Un-adjust what Yahoo sends.** A fetched close on day `d` is multiplied
  by the ratio (numerator / denominator) of every split in the same response
  dated after `d`, then rounded to 4 places. The response holds every split
  that can have adjusted its closes: those after the first day fetched, up
  to today. This is a pure function in `prices.service.js`
  (`realCloses(quotes, splits)`), unit-tested.
- **Why not adjusted prices and adjusted shares instead:** every past value
  would depend on splits that came later, manual prices and trade prices
  would have to be converted, a split not entered yet would also change the
  past, and the Net Worth month ends already written would move. With real
  prices only the days after a missing split are off, which is what the hint
  is for.
- **A close from before a split.** On the split's date, before its first
  close is saved (the morning of, or a weekend when the user dated it before
  the ex-date), the newest close is the old price and the value would be the
  ratio times too high. The ledger divides a close dated before a split it
  has applied by that split's ratio (see "Ledger"). The page then shows that
  adjusted price.
- **Prices already saved** can be adjusted for splits inside their range,
  and no split has been saved for the hint. The migration deletes the fetched
  closes (not the manual ones), so the next refresh backfills each security
  from its first activity with the new rule and saves its splits. Opening the
  Portfolio or Net Worth page refreshes; until then values are incomplete,
  and the Net Worth sync leaves incomplete months as they were. A security
  that Yahoo no longer lists (delisted) would lose its history: open
  question 2.
- **Risk:** Yahoo sometimes lags a day in adjusting after a split. The
  overlap week is fetched again on every top-up, so a lag shorter than a
  week heals itself; otherwise a manual close fixes a day.

## Storage (migration 025)

`025-portfolioSplits.sql`, and the same in `setupDatabase.sql` for new
databases; `schemaVersion` in `db.js` goes up.

- `portfolioActivity.activityType` gets `'split'`
  (`MODIFY activityType ENUM(..., 'split') NOT NULL`).
- Two columns, `activitySplitNew SMALLINT UNSIGNED NULL` and
  `activitySplitOld SMALLINT UNSIGNED NULL`: 2 and 1 for a 2-for-1, 1 and 10
  for a 1-for-10. Two whole numbers keep 1 for 3 exact, and match Yahoo's
  numerator and denominator. A decimal ratio couldn't.
- New table `securitySplit` (`securityID`, `splitDate`, `splitNew`,
  `splitOld`; primary key (`securityID`, `splitDate`); foreign key to
  `security`): the splits Yahoo listed, saved by the refresh, read only for
  the hint.
- `DELETE FROM securityPrice WHERE NOT priceManual;` (see "Prices already
  saved").

**What a split uses** (`usesField`, `clearUnusedFields`): the date, account,
type, security, the two ratio fields and the memo. It has no shares, price,
fee, fill fields, rate, CAD amount, settlement date or conversion memo; the
API sets them to null. Every other type gets null ratio fields.

**Checks** (`activityColumns`, `prepareActivity`): `activitySplitNew` and
`activitySplitOld` are `nullable(integer(1, 10000))`; a split needs both and
a security, and they can't be equal ("Enter a ratio such as 2 for 1"). The
ratio isn't reduced (4 for 2 is stored as typed and matches 2 for 1).
`setAmount` sets a split's amount to null instead of asking for one.

## Ledger (`utils/portfolio.js`)

- **`applySplit`:** the position's shares become shares x new / old,
  rounded to the millionth (100 shares 1 for 3 is 33.333333). `cadCost` and
  `nativeCost` stay, so `avgCost` changes and no gain is booked. No cash is
  recorded, so a split never makes a value incomplete.
- **A split needs shares.** One on a security the account doesn't hold on
  its date is refused with a 400 ("TFSA holds no AAPL on 2020-08-31"), like
  a sale of more than is held. `checkSalesCovered` already replays the whole
  ledger on every create, edit and delete, so the same check refuses
  deleting a buy a split needs, or moving it after the split. Its comment
  and name say it covers splits too.
- **Order on a day.** A split comes before the day's trades, since the
  shares trade split from the morning of its date. `inFillOrder` puts a
  day's splits first (after the budget rows, which have no ID); both
  `portfolioAt` and `valueHistory` use it, so they stay the same.
- **Fractional shares** (DRIP) multiply like whole ones. A reverse split's
  cash for a fraction is a separate Sell the user enters, of that fraction,
  at the broker's price and amount, on the same day (after the split).
- **Closes from before a split.** The position keeps the dates and ratios
  of the splits applied to it. `holdingOf` gets each close with its date
  (`marketOn` and `valueHistory` keep `{ close, date }` per security instead
  of the bare number) and divides a close by the ratio of every split dated
  after the close's date.
- **Sales, gains and the day's change** work unchanged: a sale's share of
  the cost is shares sold / shares held, both in post-split shares. On the
  split's date the holding's change is 0 (10 x 160 the day before,
  20 x 80 that day).
- **Unit tests** (`test/portfolio.test.js`): a split before, between and
  after trades; a sale covered only after a split; a reverse split with a
  cash-in-lieu sale; fractional shares; a split with no shares refused;
  a split's own day ordering against a buy entered earlier; a close from
  before the split divided; `valueHistory` giving `portfolioAt`'s values on
  every day of a history with a split.

## Prices and the hint

- **`history()`** returns `{ closes, splits }`: real closes as now, and the
  response's splits as `{ date, splitNew, splitOld }`, dated in the
  exchange's zone like the closes. A split whose numbers aren't whole
  (a rare stock dividend) un-adjusts the closes but isn't saved.
- **`fetchAndSave`** also saves the splits (`INSERT ... ON DUPLICATE KEY
  UPDATE`) in the same transaction. Yahoo only lists the splits inside the
  fetched range, so a split happening now is caught by the next top-up, and
  older ones by a backfill (hence the migration's re-fetch).
- **The hint** (`splitHints` in `Portfolio.queries.js`, used by `snapshot`):
  for each saved split dated on or before the snapshot's date, and each
  account that held the security the day before (from the ledger), a hint
  unless the account has a Split of that security with the same ratio
  (cross-multiplied) dated within 7 days either side. A hint is
  `{ portfolioAccountID, securityID, symbol, splitDate, splitNew, splitOld }`.
  `GET /api/portfolio` returns `splitHints`; it still contacts no one.
- **Mock prices** (`PRICE_SOURCE=mock`): one made-up symbol, `SPLT.TO`
  (CAD, as the mock's search gives every `.TO`), split 2 for 1 on
  2022-12-01. The mock answers like Yahoo: closes of 80 every weekday
  (already adjusted) and the split when it is in range, so the real closes
  saved are 160 before and 80 from Dec 1. Every other symbol is as now, so
  the seed's values don't move.

## Net Worth

Generated month ends come from `valueHistory`, so they follow the same rule.
Saving a Split runs `syncLinked` like any activity write, which corrects the
months from the split on (until then they were too low by the ratio). Months
before the split don't move. After the migration's re-fetch, the refresh's
own `syncLinked` rewrites any month whose value changed.

## Screens

- **Type:** "Split" joins the Type options in the grid and the phone
  dialog (`ACTIVITY_TYPES` in `activityFields.js`, a chip colour of its
  own, `secondary`).
- **Activity grid:** a **Ratio** column after Symbol, shown as "2 for 1"
  and edited as text ("2:1", "2 for 1", "2/1", "1:10"), read by a pure
  `parseSplitRatio` in `activityFields.js` (unit-tested) through the
  column's `valueParser`, with `preProcessEditCellProps` refusing what it
  can't read. The column's `valueGetter` and `valueSetter` map it to the two
  fields. `isCellEditable` (through `usesField`) allows only date, account,
  type, symbol, ratio and memo on a saved split; Shares, Price, Fee,
  USD/CAD and Amount are blank. Open question 3 is whether the column is
  always shown.
- **Phone dialog** (`ActivityEditDialog.jsx`, `activityFromForm`): for a
  Split, the fields are Date, Account, Type, Symbol, Ratio and Memo. The
  ratio's help text: "New shares for old: 2:1, or 1:10 for a reverse split.
  Date it on the first day it trades split."
- **Activity card:** "Split AAPL", no amount, details "Aug 31, 2020 · TFSA ·
  4 for 1" (`ActivityCard`).
- **Holdings grid and cards:** no change; shares and average cost follow
  the ledger.
- **The hint:** an Alert with the page's other alerts (above the charts,
  so it shows on both tabs), one per hint, for the accounts in view:
  "Yahoo lists a 4-for-1 split of AAPL on Aug 31, 2020, and TFSA has no
  Split for it. Its value is off from that date until you add it." With an
  **Add split** button (open question 5), which opens the Activity tab with
  a new row filled in (desktop and inner screen) or the dialog filled in
  (phone). Nothing is saved until the user saves. The text wraps on the
  cover screen (480 wide); the button sits under it there, as an Alert's
  action does.
- **"Incomplete" note:** `incompleteReasons` leaves splits out of "some
  activities have no CAD amount".
- **Undo:** the `portfolioActivity` resource's `ACTIVITY_COLUMNS` gets the
  two ratio fields, so edits, deletes and restores carry them;
  `activityChanges` sends them like the other fields.

## Assistant

- **Tools** (`Assistant/tools/portfolio.js`, `portfolioChanges.js`): `split`
  joins both `ACTIVITY_TYPES` lists, and the activity arguments get
  `splitNew` and `splitOld` (whole numbers 1 to 10000), mapped in
  `activityBody` and `activityRow`. The `AMOUNTS` text adds: "A split needs
  securityID, splitNew and splitOld (2 and 1 for a 2-for-1, 1 and 10 for a
  1-for-10 reverse split), dated on the first day the shares trade split. It
  has no amount. Cash paid for a fraction of a share is a separate sell."
- **`get_portfolio`** returns `splitHints` (for the account asked about),
  and its description says what they are.
- **System prompt:** the line "Stock splits and USD cash balances aren't
  supported..." becomes two: USD cash isn't supported; a split is a Split
  activity, never a sell and a buy. "When get_portfolio has splitHints, tell
  the user, and add the split only when they ask or agree."
- **Mock phrases:** "split xeqt 2 for 1" calls `create_portfolio_activities`
  with one split of security 1 in account 1; "check splits" calls
  `get_portfolio`, and the mock says how many hints came back.
- **Labels:** none new (no new tool).
- **Undo:** the existing `recorded` wrapper covers it.

## Shorter tool errors (assistant panel)

A model that emitted a broken tool call got the AI SDK's validation error:
one very long first line ("Invalid input for tool ...: Type validation
failed: Value: {...}") and a zod report after it, about 30 lines, all in red
under the card.

- **In `toMuiMessages.js`** (pure, unit-tested): for a part in
  `output-error`, `errorText` becomes the first non-empty line, cut at 120
  characters with "…". The full text goes into the card's Input section, the
  one that holds the raw arguments and is collapsed by
  `slotProps.messageContent.partProps` today: that section's value becomes
  the arguments (as MUI formats them, JSON) followed by a blank line and the
  full error, as one string (MUI shows a string as it is). The title is
  still worked out from the original input.
- MUI X Chat's section components aren't exported, so a separate "Error"
  section would mean copying their look into our own `error` slot; open
  question 9.
- An error of one short line shows as now.

## Security

- No new route. The ratio fields go through `pickColumns`
  (`integer(1, 10000)`), like every other column. A split is checked by the
  same ledger replay as a sale, inside the account lock.
- Yahoo gets nothing new: the splits are already in the responses it sends
  for the symbols we ask for.
- The hint is read-only and built from saved rows. The assistant's split
  goes through the approval card like any other change (or runs at once
  when the user chose "Allow"), and MCP needs `budget:write`.

## Tests

- **Unit, backend:** the ledger tests above; `realCloses` (a split in the
  range, two splits, none, one dated on the first day); the hint rule
  (no shares the day before, a matching split 3 days off, a different
  ratio); `prepareActivity` clearing a split's other fields.
- **Unit, frontend:** `parseSplitRatio`, `usesField` for a split, the card
  text, `incompleteReasons` (moved out of `Portfolio.jsx` into
  `portfolioData.js` to test it), and the error shortening in
  `toMuiMessages.test.js`.
- **API** (`specs/api.spec.js`, "portfolio"): refusals that happen before
  an insert: a split with no ratio, a 1:1 ratio, a ratio of 0 or 10001 or
  2.5, no security. A split with no shares to split is refused only after
  its insert, which uses an ID, so it is a unit test, not an API test.
- **E2e** (`specs/interactions.spec.js`, `@portfolio`, after "portfolio
  activity grid"): buy SPLT.TO in the TFSA on 2022-11-15, refresh (the
  backfill saves the mock's split), see the hint, Add split from it, save,
  see the hint go and the holding at 20 shares with half the average cost
  and the same value, undo (hint back) and redo; then delete what the test
  added. A phone test adds a split through the dialog. The assistant's
  "split xeqt 2 for 1" approved and undone in "assistant portfolio tools".
  A broken tool call isn't something the mock can send through the AI SDK,
  so the error shortening is a unit test only.
- **Screenshots:** open question 8. The Portfolio baselines change only
  if the seed shows a hint.

## Phases

| # | What | Agent | Effort |
| - | ---- | ----- | ------ |
| 1 | Migration 025 and `setupDatabase.sql`, column map and checks, ledger (`applySplit`, day order, closes before a split), unit tests, API refusals | Opus | 1 day |
| 2 | `realCloses`, saving `securitySplit`, the mock's SPLT.TO, `splitHints` in the snapshot, unit tests | Opus (same agent) | 0.5 day |
| 3 | Page: Type, Ratio column, dialog, card, hint Alert and Add split, undo columns, frontend unit tests | Sonnet | 1 day |
| 4 | Assistant: tool types and arguments, `get_portfolio` hints, prompt, mock phrases; the error shortening in `toMuiMessages.js` | Sonnet | 0.5 day |
| 5 | E2e specs, `AGENTS.md` "Portfolio", the user guide, full suite | orchestrator | 0.5 to 1 day |

About 3.5 to 4 days. Phases 1 and 2 are one Opus agent in sequence (the
same files, and the money rules). Phase 3 starts once phase 1 is merged
(the row's shape) and can run beside 2, given the hint's shape above.
Phase 4 touches only `Assistant/` in both packages, so it can run beside 3.

## User guide (`docs/user/guide.md`)

In "Portfolio", after "Enter what happened": a **Split** is a type of its
own, with its ratio (2:1, or 1:10 for a reverse split), dated on the first
day the shares trade split; cash paid for a fraction of a share is a Sell.
The shares change and the cost doesn't, so it books no gain. Under
"Prices": prices are the real ones of each day, and a note at the top of
the page says when Yahoo lists a split you haven't entered. No new
screenshot is needed; the user may retake `portfolio.png` if a hint shows.

## For the user to do

- Check whether any holding split between its first activity and today
  (AAPL's last was 2020-08-31), and whether any security is no longer listed
  on Yahoo (open question 2).
- After the deploy, open the Portfolio once so the prices are fetched again,
  then enter the splits the hints list.
- Try the Ratio cell, the dialog and the hint on the Fold's cover and inner
  screens.

## Open questions (recommended answer first)

1. **Which prices are saved?** *Recommended:* real prices: Yahoo's closes
   are un-adjusted with the splits in the same response, and a Split
   activity changes the shares. Alternative: keep Yahoo's adjusted closes
   and work every past date in post-split shares; past values and Net Worth
   months would move whenever a split is entered or missed.
2. **Re-fetch the saved prices once?** *Recommended:* yes, the migration
   deletes the fetched closes and the next refresh backfills them, which
   also saves the past splits for the hint. Manual closes stay. A security
   Yahoo no longer lists would lose its fetched history, so the user checks
   there is none first. Alternative: no reset, if the user confirms that
   none of their holdings split since its first activity; past splits then
   give no hint.
3. **Ratio column always shown?** *Recommended:* yes, after Symbol, about
   90px, blank on other types; an optional column (shown only when a split
   is in view) would be hidden just when a new row needs it. Alternative: an
   optional column, with code to show it while a new row's type is Split.
4. **How close must a Split be to Yahoo's date to count as entered?**
   *Recommended:* 7 days either side, same ratio. The Add split button fills
   in Yahoo's date.
5. **An Add split button on the hint?** *Recommended:* yes, it fills in a
   new row (or the dialog) for the user to check and save. Alternative: text
   only, and the user adds it by hand.
6. **Dismissing a hint the user thinks is wrong?** *Recommended:* no, not
   now (it would need storage); entering the split clears it. Add one later
   if Yahoo turns out wrong for a holding.
7. **A split on a security the account doesn't hold then?** *Recommended:*
   refused, like a sale of more than is held, so a wrong account or date is
   caught. Alternative: allowed and does nothing.
8. **Tests and screenshots of the hint.** *Recommended:* leave the seed
   alone; the interactions test with SPLT.TO checks the hint, and the
   orchestrator reads that test's recorded screenshots at cover and desktop
   width. Alternative: seed a `securitySplit` row for AAPL (Nov 1) so every
   Portfolio screenshot in `responsive-screens.spec.js` shows a hint; its
   prices wouldn't match a split, and the Portfolio baselines are
   re-recorded.
9. **Where the full tool error goes.** *Recommended:* in the existing Input
   section, after the arguments. Alternative: an Error section of its own,
   our own `error` slot copying MUI's section look.
10. **Ratio limits.** *Recommended:* whole numbers from 1 to 10000, not
    equal; 1.5 for 1 is typed as 3:2.
11. **A close from before a split** (the morning of its date, or a split
    dated before the ex-date). *Recommended:* the ledger divides it by the
    ratio. Alternative: leave it, and the value is the ratio times too high
    until the first close after the split is saved.
