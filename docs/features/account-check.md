# Checking an account against your bank

**Status: shipped** in v2.57.49 (agreed with Kristian, 2026-12-31). How it works is in [account-check.md](../code/account-check.md).

## Why

The app is only right while each account says what the bank says. A purchase that was never typed, was typed twice or has a wrong amount stays unnoticed, and every envelope is then a little off. Nothing in the app asked people to compare, or said when they last did. Other budget apps call this reconciling. That is accountant talk, so the app says **checked**.

A date alone would only say that someone pressed a button. So the date comes with a small check that compares the two balances.

## What it looks like

1. **The Accounts panel** says under each budget account when it was last checked: "Checked 3 days ago", or "Not checked yet". After 30 days it turns orange. There is no other nagging.
2. **Tap an account:** "Does Chequing match your bank?", with the app's balance. **Yes, it matches** saves today's date.
3. **No, it's different:** type what the bank says. The app shows the difference and helps to find it:
   - a pending transaction for exactly that amount, or all the pending ones when they add up to it: has it gone through? One tap marks it cleared;
   - else what to look for (missing, in twice, typed wrong), and **Add a correction**, a transaction in Available to Budget for the difference, which also saves the date.

## Decisions

| Question | Choice | Why |
| --- | --- | --- |
| Per account or for the budget? | Per account | Each one has its own bank balance to compare with |
| Per person? | No, the household's | It says something about the account, not about who looked |
| Which balance? | The one without pending | A bank's own balance leaves pending ones out |
| Lock checked transactions, as YNAB and Actual Budget can? | No | It gets in the way of fixing old mistakes. The price: someone can change an old transaction and the account still says "checked" |
| Investment accounts? | Left out | Their value comes from trades and prices |
| Keep every check? | No, only the last date | Nothing reads the others |
| A starting balance typed today? | Doesn't count | Checking it once is how a new user meets the check |

## Where it touches the rest

- **CSV import:** an import that ends on the bank's own balance ("Matches your bank's file", or a new account that takes its balance from the file) is a check, dated the file's last day. It never moves the date back. Undoing the import puts the old date back.
- **Undo:** a check is one step, with its correction if it had one.
- **Getting started:** a new optional step, **Check an account**, whose tour does one with the user. It is done once any account was ever checked. The look around in the sample budget has a stop for it.
- **The sample budget:** its accounts have dates, and a check works there like the other changes (nothing is saved).
- **The assistant** sees when each account was last checked and can do the check: it is told the bank's balance, and the server refuses to mark the account when the two differ, so it can't say "checked" for an account that is off. Its first-time setup ends with a check of every account.
- **The user guide** has a section for it, which the assistant reads too.

## Database

Migration 044: `account.accountCheckedDate DATE NULL`. No date for existing accounts.

## Not in this change

- Locking, a history of checks, and a list of what changed since the last one.
- Reminders. The orange line is all there is.
- Bank sync, which could do the check by itself.
