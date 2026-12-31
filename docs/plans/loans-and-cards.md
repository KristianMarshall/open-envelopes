# Loans and credit cards

**Status: step 1, loans on Net Worth, is built (31 Dec 2026; how it works: [loans](../code/loans.md)). Steps 2 and 3 are a plan, mocked up.**

Someone with a mortgage types its balance on Net Worth by hand, again and again. Someone with an old balance on a credit card has nowhere in the budget to put it. Both are money owed, with a rate, that gets paid down.

Two wishes from Kristian (2026-12-30) shape this:

- A mortgage shouldn't have to be typed in each time: the app works it out, and you check now and then that it is right.
- It isn't forced on anyone and doesn't make the app look busier. You choose it by marking an account as a card or a loan.

## What people see

**Settings > Accounts** gets a **Type** in place of the Investment box: Everyday, Credit card or line of credit, Loan, Investment, each with a line on when to pick it. Everything below shows only for an account with that type. A budget with neither sees the Type column and nothing else new.

### A loan

- **Set up:** which Net Worth item it is (or a new one), the kind (fixed rate mortgage, variable rate mortgage, or car, student or other loan), what is owed today, the rate, the payment, how often and the next date. Optional: the envelope it is paid from, and under "More" the part of the payment that isn't for the loan, such as property tax.
- **On Net Worth:** the balance goes down by itself. A **Loans** list above the entries shows each one's balance, about when it is paid off, and when it was last checked. The list is only there when there is a loan.
- **Check the balance:** type what the lender says, see the difference, save. The app carries on from that number. A large difference asks whether the rate or the payment changed.
- **Open one:** how much of the last payment went to interest, and a slider for "what if I paid more a month".

### A credit card or line of credit

- **Paid in full every month:** choosing Credit card sets nothing else up. It works as cards do today.
- **With an old balance:** what is owed today, how much of it is the old balance, the rate, and what to put towards it each month. The app makes one envelope, "Visa old balance".
- **On the Dashboard** that envelope says "$2,808.90 to go" with a bar that fills as it is paid down. It isn't red and has no Cover button.
- **Credit cards** is its own section, under Accounts on the Accounts panel and on the phone's Dashboard, the way Investments has one. It lists the accounts marked as cards. A card with an old balance also shows "Ready to pay $670.00" and **Pay card**.
- **Pay card** shows where that amount comes from (what you owe, less the old balance left for later months) and fills it in. It records the payment as a transfer between the two accounts; you still pay at your bank.

## How a loan is worked out

The Net Worth entries stay what they are. For a loan, an entry is a check: the balance on that day. From the latest entry on or before a date, the app rolls forward to that date, one payment at a time:

`balance = balance + interest for one payment period - payment`

Nothing generated is stored, so a corrected rate or an added check changes every later month by itself, and the old hand-typed entries stay right.

**Interest for one period**, with rate `r` and `n` payments a year:

| Kind | Interest added | One period |
| --- | --- | --- |
| Fixed rate mortgage | twice a year | `(1 + r/2)^(2/n) - 1` |
| Variable rate mortgage | monthly | `(1 + r/12)^(12/n) - 1` |
| Car, student or other loan | monthly | `(1 + r/12)^(12/n) - 1` |

[Canadian fixed mortgages compound twice a year](https://www.yorku.ca/amarshal/mortgage.htm); [variable ones differ by lender](https://www.truenorthmortgage.ca/blog/semi-annual-interest-compounding-vs-monthly), so monthly is a starting guess that the check puts right. The kinds are for Canada first; a US fixed mortgage compounds monthly and fits "other".

Tried on a made-up $320,000 mortgage at 4.79% over 25 years:

- The formula gives the published example's payment to the cent ($100,000 at 6%: $639.81).
- Treating a fixed mortgage as monthly, [as YNAB does](https://support.ynab.com/en_us/handling-interest-in-loan-accounts-a-guide-r1Y17LAkj.md), is $153 off after one year and $804 after five.
- Counting the exact days between payments swings by up to about $76 from month to month against equal periods. So: equal periods.

Real lenders round and time things their own way, so a small difference at a check is normal. It has not been tried against a real statement yet.

**Payments:**

- **No envelope:** each payment counts as made on its date.
- **With an envelope:** its transactions are the payments, extra ones too, the way a funding envelope feeds an investment account. A missed payment then shows, because the balance goes up. The envelope should be one that only pays this loan.

**A new rate or payment** (a renewal, a variable rate) is saved with the date it starts, so earlier months keep theirs.

## How a card is worked out

Accounts add up to the envelopes, and that must stay so. The old balance goes in an envelope as a negative balance, moved there from Available to Budget by one Extra transfer. For a card with $3,420 owed, $3,000 of it old:

| | Available to Budget | Visa old balance |
| --- | --- | --- |
| The card's starting balance, as for any account | -$3,420 | |
| The transfer | +$3,000 | -$3,000 |
| Result | -$420, this month's shopping | -$3,000, to pay down |

So the starting balance code, the balance views and Got Paid stay as they are.

- **Setting money aside** is the envelope's normal budget. Got Paid fills it.
- **Interest** is the bank's own transaction on the card, put in this envelope. The app estimates it for the payoff date only and never adds it.
- **Ready to pay** = what the card owes - what is left of the old balance. That is this month's shopping, already covered by its envelopes, plus what was set aside. Pending transactions count, since envelopes count them.
- **Paying more than that** moves the rest from Available to Budget to the envelope. Without this, the budget would show money that has left the bank.
- **An overspent envelope** makes "ready to pay" too high by that amount, so the line says so when there is one.

Checked with a throwaway script over 20,000 random budgets of 60 steps, never paying more than "ready to pay" or overspending an envelope: the money in the other envelopes always equalled the bank accounts less "ready to pay".

**Is a negative envelope odd?** It is not how YNAB does it: YNAB keeps the debt on the account and a payment envelope beside it. [Actual Budget](https://actualbudget.org/docs/budgeting/credit-cards/carrying-debt) does it this way, and works out the payment the same way. It fits here because it needs no special rule in the balances. The screen never shows the minus.

**An account that is already there:**

- Marking a card is free to change, both ways. The table is the same.
- If the card's balance here is less than what the bank says, the old balance was never entered: the difference goes on its starting balance first.
- If the debt is on Net Worth, as the guide says today, the set-up offers to stop it there, with a 0 entry, so it is counted once.

**A line of credit** you still borrow from is a card, and the type's name says so. One you only pay down is a loan. (Kristian agreed, 2026-12-31.)

## What changes in the code

- **Migration** (numbers taken when building; step 1 is 045):
  - `account`: `accountType` (`everyday` or `card`), `cardRate`, `cardCategoryID` (the old balance's envelope, unique).
  - `loan` (built, with the rate, payment, frequency and payday on it): adds `loanCategoryID` (nullable, unique) and `loanOtherAmount`.
  - `loanTerms`: those terms, each `from` a date, moved off `loan`.
- **Backend:** `utils/loan.js` (pure, unit-tested) rolls a balance forward; `getNetWorthReport` uses it for items that have a loan. Routes for a loan and its terms.
- **Accounts** (`accountRows.js`): a third kind of row for loans. The Investment column becomes Type.
- **Below zero** is allowed for a card's starting balance and still refused for the others, which now suggests Credit card instead of Net Worth. This changes the 2026-11-07 decision in [known issues](../../KNOWN_ISSUES.md), for cards only.
- **The card's envelope:** no Cover or low balance warning, not counted as overspent, and it can't be deleted while the card has a balance. The set-up transfer is left out of "Paid down this month" and of the month's Total Budgeted.
- **The rest:** undo resources, the assistant's tools and prompt (it can set up, check and explain both), the sample budget (its Car Loan becomes one), the MCP answers, the guide and the message in Settings that sends debts to Net Worth.

**First use:** no new step in the checklist. Adding a liability on Net Worth offers "Work out its balance for me", and typing a starting balance below zero offers "Is this a credit card?".

## Beside the other work

- **"Checked against your bank"** (in progress in another session) touches the Accounts panel, CSV import, the tour, the sample budget, undo, the assistant and the guide. Loans mostly stay on Net Worth; cards touch the Accounts panel. Build cards after it is merged, and use its words for a check.
- **Suggested transactions** could later offer the loan payment and the card payment. Not here.
- **CSV import** already gives a card a starting balance below zero. After it, the app offers to mark that account as a card.

## Order

Each step is its own pull request and useful alone.

1. **Loans on Net Worth:** the type, the set-up, the balance, the check, the payoff date. This is the mortgage wish, and it can't disturb the budget. **Built,** with the slider. One set of terms per loan: a changed rate also changes the past months worked out since the last check.
2. **Loans and the budget:** the paying envelope, renewals (terms with a start date), the property tax part of a payment.
3. **Cards:** the old balance, the Dashboard line, Pay card.

Tests: unit tests for the roll-forward (a published example, each kind and frequency, an extra payment, a missed one, a rate change, paid off mid-period) and for "ready to pay"; API tests for what is refused; page tests on cover, inner and desktop for the set-up, a check, and paying a card.

## Not in this plan

Working out a rate from a payment, prepayment limits and penalties, several rates on one card (cash advances, balance transfers), which debt to pay first across several, and adding interest to a card by itself.

## Questions

1. **An old card balance as its own envelope**, shown as "to go"? Suggested: yes.
2. **A loan on the Accounts panel too?** Suggested: no, only on Net Worth, so the everyday panel stays short.
