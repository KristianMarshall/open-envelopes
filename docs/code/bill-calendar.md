# Bill calendar

The page at `/bills` (`Pages/BillCalendar/`), **Calendar** in the menu: a month of bills and paydays, what is due before the next payday, and the next 30 days as a list. No table or route of its own: `bills.js` (pure, unit-tested) works it out in the browser from what the Transactions page loads.

- **What a bill is.** *Paid*: a past transaction that belongs to something that comes back by itself (`repeatingIDs` in `suggestions.js`; two a year apart don't count yet). *Due*: anything entered for a later day, repeating or not. *Expected* (✨): what `suggestTransactions` finds, but every date for a year ahead (`everyDate`) instead of the next one within the household's days. Off in Settings is off here too, with a line that says so. Money in is left out; paydays come from Budget Config.
- **Answering.** ✓ and ✕ are only on the first of each kind (`isNext`): adding a later one would skip those before it. They are `useSuggestions`, as on Transactions, so ✓ adds a pending transaction on its date and undo takes it back.
- **What the envelope holds.** A balance has every entered transaction off already, whatever its date, so `withEnvelopes` puts those back and pays all the bills in order of date. A bill is *short* only before the next payday (two weeks from now without paydays): after it, Got Paid will have filled the envelope. `short` is all the envelope lacks by then, so covering a later bill covers the ones before it. **Cover** is the Dashboard's (`Dashboard/useMoveMoney.jsx`).
- **MUI's calendar** is `@mui/x-scheduler` (`#mui-x/scheduler`): free, without a licence key, and still a beta, so look at the page again after an update. An all-day event ends the day *after*, or it throws. It hides the month's name on a phone and has buttons for views and a side panel we don't use; `BillMonth.jsx` overrides those with its class names. What it calls a resource is the envelope.
- **A phone's day** is as wide as an amount, so that is all it shows; tapping it says the rest.
- **No Accounts panel** here, so the loader fetches the balances (hidden envelopes' too) and `Hooks/useCategoryBalances.js` finds them there.
- **The sample budget** has suggestions off for the tours of Transactions; the calendar shows them all the same (`isSuggesting` in `index.js`). ✕ is refused there, as anything that isn't in the sample.

Tests: `bills.test.js`, `suggestions.test.js`, and the tag `@calendar`.
