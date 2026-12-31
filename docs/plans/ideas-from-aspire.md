# Ideas from Aspire Budgeting

**Status: idea (31 Dec 2026). Nothing here is planned or decided.**

This app started from [Aspire Budgeting](https://aspirebudget.com), an envelope budget in Google Sheets. This lists what Aspire 4.2 (November 2026) has that the app doesn't, as things we might want to add. It comes from Aspire's website ([what's new](https://aspirebudget.com/whats-new/), [features](https://aspirebudget.com/features/), [pricing](https://aspirebudget.com/pricing/)) and the app's code at 2.57.48; the sheet itself wasn't tried. "Free" and "paid" say which side of Aspire has it (its paid add-on is Turbo).

## Suggested first

### 1. Spending reports (free in Aspire)

Account Reports shows money in and out per account, and Transactions can draw a chart from its table on a computer. Nothing shows where the money went by envelope without building it yourself or asking the assistant. Aspire has five reports, and a bar or slice opens the transactions behind it:

| Report | What it answers |
| --- | --- |
| Spending | Where did the money go: each group's share, then its envelopes, then the transactions |
| Trends | How has an envelope's or a group's spending changed over the months |
| Income vs. expense | Did more come in than went out, month by month, and how much was kept |
| Budget vs. actual | Which months went over the budget, for everything or one envelope |
| Money flow | Which income went through which account to which spending |

The first four look like the useful ones, perhaps as one page with a choice of view. To decide: which to start with, whether it joins Account Reports, and how it reads on a phone.

### 2. Savings goals (free in Aspire)

An envelope has a budget and how often it comes up, so a yearly bill is already spread over the months. It has no target to reach, such as $3,000 for a vacation. Aspire's goals have an amount, a mark on the Dashboard that fills as it gets closer, and an estimate of when it will be reached. A target date, with what to put in each month to make it, would go further. To decide: whether Got Paid stops filling an envelope that has reached its goal.

## Smaller ones

- **Runway** (free): how many days the money would last if income stopped. Aspire divides what is in the accounts, less card debt, by the average daily spending of the last 12 full months, and shows nothing before 3 full months.
- **Other currencies** (free): amounts always show `$` in the US style. Aspire handles about 100 currencies, with their date and number formats. The Portfolio is in CAD, so it would need its own look.
- **Find duplicates** (paid): the CSV import looks for them in the file it is adding. Nothing looks through what is already there, such as a purchase typed twice.
- **Split a purchase several ways** (paid): Split halves the amount into two rows, and isn't on a phone. One form could take several envelopes and show what is left to place.
- **Bill calendar** (paid): the month's bills by day, paid and still due. It would build on suggested transactions, below.

## Already on the board

Aspire has these too, and [status.md](../status.md) or an open pull request covers them here:

- **Recurring bills:** suggested transactions ([plan](suggested-transactions.md), [PR 368](https://github.com/KristianMarshall/open-envelopes/pull/368)).
- **Checking an account against the bank:** [PR 416](https://github.com/KristianMarshall/open-envelopes/pull/416).
- **Loans, card debt and paying it down:** [PR 417](https://github.com/KristianMarshall/open-envelopes/pull/417).
- **Moving from YNAB:** the CSV import's second version ([doc](../features/csv-import.md)).
- **Cash flow forecast:** close to "Predicted envelope balances" in status.md, but for the accounts, day by day.
