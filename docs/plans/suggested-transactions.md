# Suggested transactions

**Status: plan (25 Dec 2026), not built. The Upcoming line it would join is built (v2.57.0).** Nothing here is decided until the questions at the end are answered.

## Why

Most of a month is the same as the last one: rent, the internet, the phone, the pay. The app has seen them all before, so it can say "the internet bill is probably coming on the 5th, about $80" and add it in one tap, instead of someone typing it after the money is gone.

## What it looks like

Suggestions are in the **Upcoming** line on Transactions, by date, among the pending ones dated ahead.

- **Folded:** `3 upcoming · -$1,485.00 · next Dec 21 · ✨ 2 suggested`. The count and total are only of real transactions.
- **Open:** a suggestion has no orange, a sparkle, and why it is there ("Every month", "Every 2 weeks"). ✓ adds it and ✕ says no.
- **Tapping one on a phone** opens the usual Add form filled in, to change the amount or date first. On a computer the row isn't edited in place: ✓ adds it, and then it is a row like any other.
- With no real upcoming ones the line reads `✨ 2 suggested · next Dec 23`.

A suggestion is not a transaction. It changes no balance, isn't in a search, an export, a chart or a total, and the assistant doesn't count it, until ✓.

## What gets suggested

Worked out in the browser from the transactions the page already has. No table for the suggestions, and no AI: the same history always gives the same ones.

1. Put the past year's transactions in groups: same vendor, envelope and account, money in and out apart. With no vendor, the same memo without month names and numbers ("November rent" and "December rent" are one).
2. Keep a group with at least three, whose gaps all fit one rhythm: weekly, every two weeks, monthly or yearly (two are enough for yearly), each within a few days.
3. Leave out amounts that jump around. The bill can move by about a fifth; the suggestion takes the latest amount. Groceries mostly drop out here, which is right: nobody needs to be told they will buy food.
4. The next date is the last one plus the rhythm. Suggest it from two weeks ahead.
5. Leave out what is there already: a transaction of the same group near that date, pending or not.
6. The pay comes from the paydays in Budget Config when they are set, not from a guess.

Account transfers, split rows and closed accounts, and deleted vendors and envelopes, are left out.

## After its day

A suggestion that was neither added nor refused stays for a week after its date, first in the line ("expected Dec 23"), and then goes. The next one comes as usual. A group that misses two in a row has stopped (a cancelled subscription) and isn't suggested any more.

## Saying no

- ✕ leaves out this one date, with Undo in the message.
- The message also offers **Never suggest this**, for the whole group.

Both have to be remembered for the household, or they come back on the next device. That is the only thing to store: one small table (vendor or memo, envelope, account, the date or "never") and a migration.

## Where it touches the rest

- **Adding one** saves a pending transaction with that date, as one undo step. Envelope balances count pending transactions, dated ahead or not, so adding January's rent in December takes it out of the envelope in December. The form should say so.
- **CSV import** knows a pending transaction by its exact amount. A bill added from a suggestion at $80.00 that comes in at $82.15 would be there twice. The import needs one more rule first: the same vendor within five days, pending, with another amount, is asked about and takes the file's amount.
- **Bank sync** (planned) has the same need, so that rule should be shared.
- **`topRows.js`** gets the suggestions as a list of their own, not as rows with a flag, so nothing that counts or saves rows can take one for a transaction.
- **First use:** the first time there is one, the line opens by itself once, with a sentence on what it is.
- **Settings > Display** has a switch to turn suggestions off.

## Effort, in order

| Step | Days |
| --- | --- |
| Finding the rhythms (pure, unit-tested against made-up histories) | 1 |
| The rows in the Upcoming line, ✓ and the filled-in form | 1 |
| ✕, Never suggest this, the table and its API | 1 |
| The import's rule for a changed amount | 0.5 |
| First use, the switch, guide and end-to-end tests | 1 |

About 4.5 days. The first step can be tried on a real budget before the rest is built, by listing what it would have suggested over the past year.

## Questions

1. **How far ahead?** Suggested: two weeks. A month shows all the bills at once, but the line is then always full.
2. **Should ✓ add it as pending on its date?** Suggested: yes. The other way is to keep it out of the balances until the day comes, which needs a new kind of transaction.
3. **Bills that vary** (hydro, a phone with extras): suggest the latest amount, or the average? Suggested: the latest.

## Not in this plan

Predicted envelope balances ([status](../status.md), Ideas) could use the same rhythms later.
