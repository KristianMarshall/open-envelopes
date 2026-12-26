# Suggested transactions

**Status: built in v2.58.0 (25 Dec 2026).** How it works now: [data grid features](../code/data-grid-features.md), "Suggested transactions".

## Why

Most of a month is the same as the last one: rent, the internet, the phone, the pay. The app has seen them all before, so it can say "the internet bill is probably coming on the 5th, about $80" and add it in one tap, instead of someone typing it after the money is gone.

## What was decided

1. **How far ahead is a setting,** in Display and updates: off, one week, two weeks (to start with) or a month.
2. **✓ adds it as pending on its date,** so its envelope counts it right away. The other way was to keep it out of the balances until the day comes, which needs a new kind of transaction. The form says so for any date ahead.
3. **A bill that varies gets its latest amount,** not an average. People change it anyway.

## What it looks like

Suggestions are in the **Upcoming** line on Transactions, by date, among the pending ones dated ahead.

- **Folded:** `3 upcoming · -$1,485.00 · next Dec 21 · ✨ 2 suggested`. The count and total are only of real transactions. With no real ones: `✨ 2 suggested · next Dec 23`.
- **Open:** a suggestion has a sparkle instead of the orange, and says why it is there ("Every month", "Every year · amount varies"). ✓ adds it and ✕ says no.
- **To change it first,** tap it on a phone or double-click it in the table: the Add form opens filled in.

A suggestion is not a transaction. It changes no balance, isn't in a search, an export, a chart or a total, and the assistant doesn't count it, until ✓.

## Asking the assistant

"Which bills are coming up?", "add this week's bills except hydro", "hydro was $92 this time", "never suggest the gym". The chat gets the same suggestions as the page, because the page's code works them out for both. Adding and leaving out wait for Approve like any change, and what was left out can be asked for again. Apps connected over MCP don't get the list: there is no page to work it out.

## What gets suggested

Worked out in the browser from the transactions the page already has. No table for the suggestions, and no AI: the same history always gives the same ones.

1. Every past transaction goes in a group: same vendor, envelope and account, money in and out apart. With no vendor, the same memo without month names and numbers ("November rent" and "December rent" are one). The whole history counts, not only the past year, or a yearly bill would never be seen twice.
2. A group is kept when its newest dates fit one rhythm: every week or two, or every one, two, three, six or twelve months, each within a few days. It takes three of them, and two for a yearly one. One odd date among the last six is forgiven.
3. **Amounts that vary** (a quarter apart or more) are kept for what comes by the month or less often, such as hydro, and need one more date: four, or three for a yearly bill. What is bought every week or two at another amount each time, such as groceries, is left out: nobody needs to be told they will buy food.
4. A subscription among other purchases at the same vendor is found by its own amount.
5. The date is the last one plus the rhythm, on the usual day of the month.
6. What is there already is left out: the same one near that date, pending or not.
7. The pay comes from the paydays in Budget Config when they are set, not from a guess.

Account transfers, starting balances, closed accounts, and deleted vendors and envelopes are left out.

Tried day by day over a year of the sample household: rent, hydro, phone, insurance and the pay came up when they were due, and two purchases that only looked regular did for a few days.

## After its day

A suggestion that was neither added nor refused stays for a week (a weekly one, three days), and then goes. The next one comes as usual. A group that misses two in a row has stopped (a cancelled subscription) and isn't suggested any more.

## Saying no

✕ leaves out this one date, with Undo in the message. The message also offers **Never suggest this**, and Settings lists those with a way back. Both are saved for the household, or they would come back on the next device. That is all that is stored, besides how far ahead (migration 040).

## The bank's file

A bill added at $80.00 that comes in at $82.15 would have been there twice, since the CSV import knew a pending transaction by its exact amount. It now asks about a pending one within five days at the same vendor or place, up to double or half the amount, and "same one" gives it the bank's amount. The planned bank sync needs the same rule.

## Limits

- A yearly bill needs two years of history, or three when it went up by more than a quarter.
- Pay added ahead is in Available to Budget at once, before it is in the bank.
- Only one of each is suggested at a time: the next weekly one comes after this one is added or refused.
- The sample budget has no suggestions: its days never change, so none would lead anywhere.

## Later

Predicted envelope balances ([status](../status.md), Ideas) could use the same rhythms.
