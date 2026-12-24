# Paydays and the third paycheque

**Status: shipped in v2.52.0 (24 Dec 2026).** How it works now: [Got Paid](../code/got-paid.md), "Paydays".

## The question

Bi-weekly pay comes 26 times a year, so two months a year have three paycheques (weekly pay: four months have five). What did the app do with the third?

- Got Paid filled the envelopes with the first two, and the third moved nothing. It stayed in Available to Budget without a word.
- To Allocate counted all 26 (`26 / 12` a month). A budget that used all of it ran Available to Budget down in every two-paycheque month until a third one came: with $2,000 pay and $4,200 of envelopes, $200 a month. So a third paycheque often wasn't all spare, and nothing said so.
- A payday without a click on Got Paid left half the month's money unmoved.

## What was decided

- **People put in their next payday and how often they're paid,** and the app works out the rest.
- **Both ways of using a third paycheque,** as a choice: a bonus (plan on two a month) or counted in the budget (plan on the average, and keep part of the third one for the other months). People do both.
- **A new budget starts with the bonus,** since it can't leave anyone short. A budget from before keeps the average, so nobody's numbers change by themselves.
- **The choice only changes the monthly income.** Got Paid fills the envelopes from the usual paycheques either way, and the part to keep is worked out from the budget itself: the envelopes' month less the usual paycheques, for each month until the next extra one. It is 0 when the budget fits in the usual paycheques.
- **Existing budgets meet it once,** after a paycheque: "Is this your regular payday?", with the choice as it stands. "Not now" is for good and for everyone in the household; Budget Config has the same fields.

## Limits

- Semi-monthly pay is the 1st and 15th or the 15th and the last day; other pairs can't be set.
- Paydays aren't moved for weekends and holidays. A paycheque within a week of a payday counts as that payday's, if it is in the same month.
- One pay per household, as before.
