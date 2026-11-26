# How to use Envelope Budget

A short tour of the app. Setting it up: [README](../../README.md).

## The idea

Your money sits in bank accounts, but in the app it's also split into
**envelopes**: Rent, Groceries, Gas, Vacation and so on. Every dollar is in
exactly one envelope. When you're paid, the money lands in **Available to
Budget**, and you move it into envelopes. When you spend, the purchase comes
out of an envelope. An envelope's balance is what you can still spend on it;
a red one means you've spent more than you put in, and the money has to come
from another envelope.

The accounts (Chequing, Savings, Cash) and the envelopes always add up to the
same total; the envelopes only say what the money is *for*.

## First steps

1. **Register.** The first visit asks for an email or username and creates a
   passkey on your device. Later the sign-in screen asks for that passkey by
   itself; if you dismiss the prompt, use **Sign in with passkey**, or type
   your email or username and choose **Continue**.

   ![Registering on a new install](images/register.png)

2. **Add your accounts** in Settings > Accounts, each with its balance today
   as the starting balance. That money goes to Available to Budget.

   ![Settings > Accounts](images/accounts.png)

3. **Make your envelopes** in Settings > Budget Config: groups (Housing,
   Everyday...) and envelopes in them, each with a budget and how often it's
   due (a $600 yearly insurance is $50 a month; the Monthly column shows that).
   Tick Hidden on an envelope you no longer use. On the right, set
   your average paycheque and how often you're paid: the app shows your
   monthly income and how much of it is still not budgeted ("To Allocate in
   Budget").

   ![Settings > Budget Config](images/budget-config.png)

4. **Fill the envelopes** with what's in Available to Budget: the
   **Got Paid** button on Envelope Transfer (below) does it for every envelope
   at once.

With an AI model connected (Settings > Assistant), you can skip steps 2 to 4:
open the assistant and choose **Set up my budget**. It asks for your accounts
and statements (photos or CSV files), proposes envelopes from your spending
and, once you agree, adds them and the transactions. Have ready the statements
since the date you want to start from, and each account's opening balance on
that date.

## Dashboard

One month of your budget: each envelope's **Balance** (what's left),
**Activity** (what was spent from it this month), **Total Budgeted** (what was
moved into it this month) and its monthly budget. Change the month with the
arrows at the top. Envelopes can be renamed, added and deleted right in the
table (on a phone, tap one: its form also has "Move money here"). The
**Accounts** panel on the right shows your account balances; its clock button
adds purchases still marked pending.

![The Dashboard](images/dashboard.png)

## Transactions

Every purchase, bill and paycheque: date, amount (negative for spending),
envelope, account, vendor and a memo. **Add Row** adds one; click a cell to
change it. A paycheque is a positive amount into **Available to Budget**.
Moving money between your own accounts (an ATM withdrawal from Chequing to
Cash) is two rows in the **Account Transfer** envelope, one negative and one
positive, so no envelope changes.

- **Pending** marks a purchase that hasn't cleared the bank yet (orange).
- **Split** (the row's menu) divides a purchase across two envelopes.
- Tick rows to delete several at once.
- On a computer you can copy and paste cells, or drag a cell's corner to fill
  the cells below, like a spreadsheet.
- Amounts take a formula, as in a spreadsheet: `=12.50*3` or `=-20-5.50`.
- The right panel lists every envelope's balance as you go.

![Transactions](images/transactions.png)

## Envelope Transfer

Every move of money between envelopes. **Got Paid** fills every envelope
from Available to Budget in one click when a paycheque arrives: each gets its
monthly budget divided by the paycheques left this month, never more than it
still needs. Add a row by hand to move money yourself, for example from
Vacation to an overspent Groceries. Tick **Extra** on a transfer that
shouldn't count towards the month's budget (a one-off top-up), so Got Paid
doesn't hold it back next time.

![Envelope Transfer, after a Got Paid](images/envelope-transfer.png)

## Net Worth

Everything you own and owe, month by month. Your budget accounts are counted
automatically. Add other things (an RRSP, a car, a loan) under **Settings**
on this page, then **Add Entry** with their value now and then; each keeps
its latest value until you enter a new one (enter 0 when something is sold or
paid off). Debts count against your net worth with or without a minus sign.
Drag across the chart to see how much your net worth changed between two
months. With some items hidden (click them in the legend), it shows the
change in the items still shown.

![Net Worth](images/net-worth.png)

## Portfolio

Your investment accounts (a TFSA, an RRSP...), valued from their trades, in
CAD, with daily prices from Yahoo Finance. It stays separate from your budget
unless you link an envelope (below).

![The Portfolio](images/portfolio.png)

**Add an account** in Settings > Accounts: **Add Account**, tick
**Investment**, and give it a name. If it already holds cash, enter that as
the starting balance, which becomes a Deposit dated today. Portfolio then
appears in the sidebar.

**Enter what happened** on the **Activity** tab with **Add activity**: a buy,
sell, deposit, withdrawal, dividend or split.

- Find a security by typing its symbol (`XEQT.TO`, `AAPL`). If the search
  doesn't find it, choose **Add by hand**.
- A buy or sell can have the time of the trade in its date, which puts
  same-day trades in the right order. Leave it at 12:00 am for no time.
- A trade's CAD amount works itself out from the shares, price and fee, and
  for a US security that day's USD/CAD rate. To match your broker, type the
  CAD amount from your statement instead: it works out the rate (US) or the
  fee (Canadian). Typing the rate or fee works out the amount.
- Deposits, withdrawals and dividends need their amount typed.
- A **Split** has its ratio instead: `2:1` for two new shares for each old
  one, or `1:10` for a reverse split. Date it on the first day the shares
  trade split. The shares change and the cost doesn't, so it books no gain.
  If your broker pays cash for a fraction of a share, enter that as a Sell.
- The columns button adds the settlement date (cash that moves later shows as
  pending until then), the broker's fill amount and a conversion memo.

![The Activity tab](images/portfolio-activity.png)

**Prices** update when you open the page, and the refresh button fetches
them now. If Yahoo doesn't have one, use **Set a closing price** on the
holding. A dash and an "incomplete" note mean a price, a rate or an amount is
missing, so the app won't guess a value. Prices are what each day really
closed at. When Yahoo lists a split of something you held that you haven't
entered, a note at the top of the page says so: **Add split** fills one in
for you to check and save.

**The value chart** shows stacked accounts or a line per account, over 6
months, a year or everything. Drag across it to see the change over that
span, which counts money you put in or took out.

**Fund it from an envelope** if you pay into the account from your budget.
Choose **Funding envelope** on the account's row in Settings > Accounts (on a
phone, tap the account). Each transaction in that envelope then shows in the
Portfolio with a **Budget** chip: spending $500 from the envelope is a $500
Deposit, and $300 put back is a $300 Withdrawal. Edit them in Transactions.
Envelope transfers don't count, only transactions. Before you confirm, delete
any deposits you typed that are also in the envelope, or they count twice.

![Linking a funding envelope](images/portfolio-funding.png)

**Add it to your Net Worth** with **Net Worth link** on the same row. It shows
which entries you typed would be replaced, then keeps one entry per finished
month up to date. Those entries are locked while linked, and become ordinary
ones if you unlink.

## Account Reports

Money in and out of each account per month, and each account's balance over
time. Exclude envelopes (Account Transfer, say) to see real spending only.

![Account Reports](images/account-reports.png)

## Undo

The arrows in the top bar undo and redo your last changes on any page
(Ctrl+Z, Ctrl+Shift+Z): edits, added and deleted rows, a whole paste or a
Got Paid as one step. Hover to see what the step was.

## Users and passkeys

Everyone in your household can share the budget. In Settings > Users,
**Invite someone** makes a link (it works once, for a day): send it to them,
and opening it creates their passkey. Someone who lost their passkey gets a
**Reset link** (it works once, for an hour); using it replaces their old
passkeys and signs them out elsewhere. **Remove** takes someone out of the
household; the budget itself doesn't change. **Your passkeys**, at the end
of the page, lists your own: add one for another device or a security key,
give them names, and remove one you no longer use (not your only one);
devices that signed in with a removed passkey are signed out. None of this
can be undone.

## The budget assistant

Once a model is set up (README, "The budget assistant"), the robot button in
the top bar opens a chat. Ask about your budget ("Which envelopes are
overspent?", "Where did my money go this month?"), attach or paste a photo of
a receipt (long or wide screenshots are fine; they are sent in pieces), or
ask it to add or change things. Changes wait for your **Approve** (or
**Approve all**), and each one can be undone from the top bar like your own.
It can also open a page with a filter set, or draw a chart.

Settings > Assistant has the models, and **Memory**: notes it keeps between
chats. **Household** notes are about the budget (how an envelope is used, when
you're paid, yearly bills) and everyone's assistant knows them; **Personal**
notes are about how you like help, and only yours knows them. Each note says
which it is and who added it, and you can edit, share, delete or turn off
memory there. Your chats stay your own.

## On a phone

The same app, with one card per row. Tap a card to edit it in a full-screen
form, or **+** to add one. The amount field there has a button to flip the
sign. Install it from the browser's menu ("Add to Home
screen") to open it like an app. Remember that passkeys need the app to be
on HTTPS for a phone to sign in (README, "Using it from other devices").

![Transactions on a phone](images/phone.png)
