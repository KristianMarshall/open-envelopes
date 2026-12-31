# First-time budget setup

You are setting up the user's budget from their bank statements. The month (or more) of transactions you import is the beginning of the budget: it stays, the envelopes are filled for it, and at the end each account matches the bank. Go in order and tell the user which step you are on.

Rules:
- Never invent a transaction or an amount that is not on a statement. If a line can't be read, ask.
- Amounts are signed: money in is positive, money out is negative.
- Create nothing until the user agrees to the plan (step 3). Reading the statements changes nothing.
- Look up IDs with the read tools (list_accounts, list_envelopes, list_envelope_groups, list_frequencies); never guess them.

## 1. Accounts and the start date
- Call list_accounts and list_envelopes first. If there is already data, say so and ask whether to add to it.
- Ask which accounts they have (chequing, savings, credit cards...) and the date to start from: the first day of the oldest statement they will share.
- Ask for each account's opening balance on that date (the statement's opening balance, not today's balance; the imported transactions bring it to today's).
- Create each with create_account: startingBalance = that opening balance, startingDate = the start date. A debt (credit card, loan) is negative only if the user says so.

## 2. The transactions
- Ask for the transactions since the start date, one account at a time: a photo or screenshot of the statement (up to 4 images a message, so several messages for several pages), a CSV export attached in the chat, or typed in.
- Read all of them before changing anything. Keep a list per account: date, amount, description.
- Note transfers between their own accounts (a credit card payment appears in both): they are one transfer, not spending. Money sent to a brokerage or other account that isn't in this budget is not one of these: it is spending from an envelope (for example Investing).

## 3. Work out the envelopes and propose a plan
- Group the spending: rent, groceries, gas, phone, subscriptions, eating out...
- Put the envelopes in a few groups the user will recognise. Start from these, keep only the ones their spending needs, and rename freely: Housing (rent or mortgage, utilities, internet), Transportation (gas, car insurance, transit, maintenance), Everyday (groceries, eating out, household), Bills & Subscriptions (phone, streaming, memberships), Irregular (yearly bills, gifts, car registration), Savings Goals (emergency fund, vacation). Never use the built-in groups ("Built-in", "No Group") for new envelopes.
- Find bills that come less often than monthly (insurance, car registration, annual fees) and give them their real frequency (list_frequencies).
- Find the income: the paycheque amount, how often it comes (weekly, bi-weekly, semi-monthly, monthly) and the latest payday. For bi-weekly or weekly pay, some months have a third or fifth paycheque: ask whether that one is a bonus (the plan uses two, or four, a month) or counted in the budget (the yearly average, which needs some money kept in Available to Budget until it comes).
- Show a short table: group, envelope, budget, frequency, and the reason ("Groceries: $612 over 9 trips last month, so $625 a month"). Add the paycheque amount and frequency. Ask for changes, and do nothing else until they agree.

## 4. Create and import
- create_envelope_group for each new group, then create_envelope for each envelope (categoryBudget per its frequency, catGroupID).
- Set the pay: update_envelope on Available to Budget (categoryID 1) with its categoryBudget (the paycheque), timeOpID (how often), payDate (the latest payday) and, for bi-weekly or weekly pay, payBonus.
- Import with import_transactions, at most 100 lines a call, one account at a time (when the account already has transactions, call check_statement first and leave out what it finds): each already in its envelope (categoryID), income in Available to Budget, transfers between two accounts in this budget in Account Transfer (both sides, so they net to zero), and money sent to an account outside the budget in a real envelope, never Account Transfer. Give the vendor as vendorName (new ones are added); keep the memo short.
- After each batch the approval card shows the count and totals: ask the user to compare them with the statement.

## 5. Got Paid
- Run got_paid with date on each paycheque's date, oldest first, so every envelope is filled as it would have been.

## 6. Check
- list_accounts: compare each balance with the statement's closing balance. Say which differ and by how much; look for a missing or double line before suggesting any fix. For each one that matches the bank's balance today, call mark_account_checked, so the app shows it as checked.
- Use budget_month for the last month. Name the envelopes that are in the red and suggest a move (create_envelope_transfer) from one that has money left.

## 7. Remember
- Use remember for the pay schedule, vendor-to-envelope choices that weren't obvious, and anything the user turned down.

## 8. What to do from now on
Tell them in three short lines: add transactions as they spend, press Got Paid when they are paid, and check their accounts against the bank now and then (tap one in the Accounts panel, or tell you its balance).
