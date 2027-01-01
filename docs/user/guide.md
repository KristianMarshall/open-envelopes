# How to use Open Envelopes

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
   passkey on your device. It also asks for the **setup code** that the
   install printed at the end, so nobody else can register first. The code is
   in the install folder's `.env` file too, as `SETUP_CODE`. (An install without
   one, like the one pictured, doesn't ask.) Later the sign-in
   screen asks for your passkey by itself; if you dismiss the prompt, use
   **Sign in with passkey**, or type your email or username and choose
   **Continue**. You then stay signed in on that device for as long as you
   use the app: only 30 days without opening it sign you out. On a device
   that doesn't have your passkey, choose **Sign in with another device**
   ("Users and passkeys", below).

   ![Registering on a new install](images/register.png)

   Your budget then greets you once with a welcome and three choices: **Show
   me around** (a short walk around a sample household's budget, where you can
   tap and try anything and nothing is saved, with more at the end if you
   like: net worth, investments, reports and the assistant; **Leave**, at the top of the
   page, brings you back to yours, and Settings › Display and updates opens the
   sample again), **I get it, help me set up** (opens the
   checklist) and **Nah, I've got this** (hides the checklist). Someone
   invited into a budget that's already set up gets only the first and the
   last. The **Getting started**
   checklist sits above a button in the bottom-right corner ("Getting started
   · 1 of 5"; round, with the steps left, on a phone). It lists the steps below
   and ticks each one off by itself once it's done (the button pulses). The
   first step not done is open, with its buttons. Tap **Show me** on any step
   for a short guided tour that takes you to the
   page and does the step with you: when it's your turn (choosing the page in
   the menu, or **Take me there** if you'd rather, typing your first
   account, your pay, an envelope, a transaction, tapping Got Paid) it says
   **Your turn** and waits, then moves on by itself once it's saved (**Skip
   this bit** moves on without it). **Next** and **Back** move between the
   stops, and at the end of a page you can **Look around** first (the button
   in the corner carries on when you're ready) or **Continue**. The **×**, or Escape, pauses the tour, and **Resume tour** in the
   bottom-right corner carries on where you were. While a tour runs, that
   button shows how far along you are ("Tour · 3 of 9"); its list jumps to
   another part of the tour or ends it with **End tour**. Any step can be
   toured again, done or not. When the tour ends, the checklist opens again
   with the next step open. Close the checklist with its **×**; the button opens it again.
   **Hide this** puts it away for you, on every device, after asking
   (Settings › Display and updates has **Show it again**). Each person in the
   household hides it for themselves.

   Once the last step is done it opens to say **You're set up** and lists
   **optional steps** that people usually take next: meet the assistant (if you have
   one), make it yours (pick your colours), install the app, track your net worth, track your investments,
   invite someone, and, on an install that updates itself, turn on automatic
   updates. The five setup steps fold into **Setup steps**; open it to tour any
   of them again. The button then reads "Optional steps · 1 of 6". Do them in any
   order. Each step's circle is a checkbox: tick it to cross the step off
   when you're not interested (hover it to see; the title gets a line through
   it), and tick it again to bring the step back. A step that is really done
   has a filled tick you can't click. **Show me** starts a step's tour (any
   step works, to see where things are). Net worth and investments show you
   the page on the sample budget first, then ask: **Show me how to add mine**
   takes you back to your budget and walks you through adding yours, **Maybe
   later** just takes you back. Crossing off is for the whole
   household: it's crossed off on every device and for everyone. Once every
   optional step is done or crossed off the button goes away; **Show it
   again** in Settings › Display and updates brings the crossed-off ones back,
   for everyone.

2. **Add your first account** in Settings > Accounts, with its balance today
   as the starting balance. That money goes to Available to Budget. Add the
   rest of your accounts the same way. The step ticks off once an account has
   money in it. A starting balance can't be below zero: for a card you owe
   money on, start at $0 and add what you owe on Net Worth.

   ![Settings > Accounts](images/accounts.png)

3. **Set your pay** in Settings > Budget Config, on the right: your average
   paycheque (Enter saves it), how often you're paid and your next payday. The
   tour also shows you the choice for a month with an extra paycheque. The
   app then shows your monthly income and how much of it is still not budgeted
   ("To Allocate in Budget"), which is what you have to give your envelopes
   next.

4. **Make your envelopes** in Settings > Budget Config: groups (Housing,
   Everyday...) and envelopes in them, each with a budget and how often it's
   due (a $600 yearly insurance is $50 a month; the Monthly column shows that).
   Each amount you give counts "To Allocate in Budget" down. Tick Hidden on an
   envelope you no longer use. The checklist's **Add starter envelopes** adds
   a set most households use, from 🏠 Rent or Mortgage to ✈️ Vacation, at $0,
   to rename, hide, delete and give amounts (the emoji is part of the name;
   delete it if you'd rather not have it). The step's tour offers the same
   examples (**Add examples**), has you give three envelopes their amounts and
   make one of your own, and at its end asks whether to keep the examples or **Start
   blank** (the examples you haven't changed go; yours stay). The step ticks
   off once three envelopes have an amount (or one, if you've already used Got
   Paid). More in "Budget Config" below.

   ![Settings > Budget Config](images/budget-config.png)

5. **Fill the envelopes** with what's in Available to Budget: the
   **Got Paid** button on Envelope Transfer (below) gives every envelope its
   share of one paycheque. The rest stays in Available to Budget: if you're
   paid more than once a month, choose Got Paid again to fill them the rest of
   the way, or keep it for next payday.

6. **Add your first transaction** on Transactions: something you spent, so its
   envelope shows what's left, or your bank's file (**Import CSV**, below).
   The step ticks off once there is a transaction that isn't an account's
   starting balance.

The starter envelopes are one step of Undo in the top bar.

With an AI model connected (Settings > Assistant), you can skip steps 2 to 6:
open the assistant and choose **Set up my budget**. It asks for your accounts
and statements (photos or CSV files), proposes envelopes from your spending
and, once you agree, adds them and the transactions. Have ready the statements
since the date you want to start from, and each account's opening balance on
that date.

New to it? **Meet the assistant**, the first optional step, has you try it:
it types a small request for you to send (moving $5 between two of your
envelopes), and nothing changes until you choose **Approve**.

The assistant can start a step's tour too: ask it, for example, "show me how
to add an account". On a phone the chat closes while the tour runs.

## Dashboard

One month of your budget: each envelope's **Balance** (what's left),
**Activity** (what was spent from it this month), **Total Budgeted** (what was
moved into it this month) and its monthly budget. Change the month with the
arrows at the top, and add a purchase, a paycheque or a move between accounts
with **Add** beside it.

The green bar is how much of an envelope's money is left this month: full
before you spend anything, empty once it is gone. An overspent envelope is red
and has a **Cover** button, which moves what is missing in from Available to
Budget, or from another envelope you pick. When Available to Budget doesn't
have enough, **Cover** asks which envelope to take the money from. It does so
too when Available to Budget itself is below zero: you've given out more than
you have.

Tap an envelope (on a computer, click its name) to open it: what is left, what
was spent and moved in this month, and its transactions. **Move money** and
**Add purchase** start from there, and **Edit** renames it or changes its
budget. In the table on a computer you can also double-click a row to edit it,
and add or delete an envelope from the menu at its end. The
**Accounts** panel on the right shows your account balances; its clock button
adds purchases still marked pending.

![The Dashboard](images/dashboard.png)

## Budget Config

Settings > Budget Config is where envelopes and their budgets live. Envelopes
sit in groups (Housing, Everyday...); **Add Group** and **Add Envelope** add
them, and a group's row has its own add button for an envelope in it. Click a
cell to change it, or, on a phone, tap a card to edit it in a form.

- **Budget** is the amount for the envelope's **Frequency**: a $600 insurance
  bill with Yearly frequency is $50 a month. The read-only **Monthly** column
  shows that monthly amount, and Got Paid, the Dashboard and **To Allocate in
  Budget** all work from it. Leave the frequency empty for monthly.
- **To Allocate in Budget**, on the right (above the table on a narrower
  screen), is your monthly income minus every envelope's monthly budget:
  green when there's money left to give a job, red when you've budgeted more
  than you earn. Hidden envelopes still count.
- **Avg Paycheque** and **Frequency** there are your pay; they make
  **Monthly Income**. **Next payday** shows what's coming up, and the months
  with an extra paycheque. See "Months with three paycheques" below. Once
  they're all filled in, they fold into one line, **Your pay**, the next time
  you open the page; tap it to change them.
- **Hidden** takes an envelope off the Dashboard and out of Got Paid. Use it
  for one you don't use now. Its balance stays where it is.
- **Delete** (the bin) removes an envelope. One with a balance can't be
  deleted until you agree: its balance then moves to Available to Budget.
  Undo brings the envelope and the balance back. An envelope that was already
  used keeps its past transactions.
- A group with no envelopes shows **Delete group**. Move or delete its
  envelopes first.

**Formulas.** A budget can be a formula, as in a spreadsheet: type `=`
and then arithmetic (`=12.99*1.13`, `=(450+80)/2`). The grid works it out,
rounds it to cents and that is the budget; the formula stays in the cell to
edit later. Typing a plain number over a formula replaces it. A formula can
use other envelopes' budgets: while editing, click another envelope's Budget
cell (or its Monthly cell) and its address is typed for you, like `B2`
(column letter, row number, as in the grid's margins). Click **Monthly Income**
or **Avg Paycheque** on the right to type `INCOME()` or `PAYCHECK()`, so
`=INCOME()/50` is a fiftieth of your monthly pay and follows it when your pay
changes. On a computer a bar above the table shows the focused cell's formula
and result; you can edit there too.

When a budget changes, every formula that uses it is worked out again and
saved, and one Undo puts them all back. A formula that can't be worked out
(dividing by zero, pointing at itself or an envelope you deleted) is refused
with a message. Ranges like `B2:B5` aren't supported. When you open the page,
budgets whose formula now gives a different amount (because you changed a
budget on the Dashboard, say) are updated and a message tells you how many.

The assistant can write a formula for you: "make my phone budget $65 plus 13%
tax" or "put a tenth of my pay in Vacation".

On a phone, the Budget field of an envelope's form takes a number, arithmetic,
`INCOME()` and `PAYCHECK()`, and shows the result below as you type. Formulas
that point at other envelopes are shown in a stored form there, so write
those on a computer.

## Transactions

Every purchase, bill and paycheque: date, amount, envelope, account, vendor and
a memo.

**Add one from the Dashboard** with its **Add** button, or on a phone with the
**+** on Transactions. Say what happened, and type the amount without a sign:

- **Spent:** picking a vendor fills in the envelope its purchases usually come
  from. The envelope list shows what each has left.
- **Received:** a paycheque goes into **Available to Budget**, and the app then
  says **You got paid** and asks whether to fill your envelopes with it. It
  lists what each would get and what you have left after; **Fill them** is the same as Got Paid below. It asks when the
  amount is in the rough range of your usual pay (half to double), so a small
  gift doesn't set it off; while the app doesn't know your pay yet, any amount
  does. Pick another envelope for a refund. If you're paid weekly or every two
  weeks and haven't set your paydays, it then asks once: **Is this your
  regular payday?**
- **Between accounts:** an ATM withdrawal from Chequing to Cash, or paying a
  card. No envelope changes. It is saved as two rows in the **Account
  Transfer** envelope.

The account starts as the one your newest transaction used.

**In the table on a computer,** **Add Row** adds one; click a cell to change it.
In a new row an amount without a sign is money spent, and `+` in front makes it
money in: `45` for groceries, `+2100` for a paycheque. A row that is already
saved keeps the sign you type.

- **Import CSV** adds the transactions in a file from your bank; see below.
- **Just added:** a transaction you add stays at the top of the table, whatever
  page you are on and whatever you searched for, so you can check it. **Done**
  sends it to its place by date, and so does leaving the page.
- **Pending** marks a purchase that hasn't cleared the bank yet (orange). The
  line above the table says how many there are, what they add up to and how old
  the oldest is, and is outlined in orange once one is more than two weeks old.
  Tap it to bring them to the top, oldest first, and tap the tick on one when it
  has cleared. They come a few at a time; the arrows beside the line show the
  others. It closes while you search, so the results have them all.
- **Upcoming** is a pending transaction dated after today, such as next month's
  rent. These wait behind a line of their own beside the pending one, so they
  don't sit on top of everything: tap it to see them, soonest first. On its day
  one becomes an ordinary pending transaction. A search finds them too. Your
  envelopes' balances already count them.
- **Suggested** transactions (✨) wait in the same line. The app looks for what
  comes back regularly in your past transactions, such as rent, a phone bill, a
  yearly insurance payment or your pay, and suggests the next one up to two
  weeks ahead. The tick adds it as pending on its date, which takes it out of
  its envelope right away, and the ✕ leaves it out. Double-click one (tap it on
  a phone) to change the amount or date first; a bill that varies starts at its
  latest amount. Nothing counts until you add it. After ✕ the message also has
  **Never suggest this**. Settings › Display and updates sets how far ahead,
  turns suggestions off, and brings back what you never wanted suggested. A
  monthly bill shows up after three or four of them, a yearly one after two or
  three.
- **Split** (the row's menu) halves the amount and adds the other half as a
  new row just below, with "(split)" added to both memos. Both halves start
  in the same envelope; change one to the envelope it really belongs to. It
  is one step to undo. There is no Split on a phone.
- **Delete several at once:** tick rows (the box in the header ticks the
  page's rows), then **Delete selected**. It asks first, and Undo brings them
  back. With rows ticked, Delete or Backspace on a cell opens the same
  question. Not on a phone.
- **Search** finds rows by any word; **Columns** and **Filters** choose what
  the table shows, and **Export CSV** saves the table as a file.
  **Reset view** clears the filters, search, grouping, sort and chart in one
  go.
- Amounts take a formula, as in a spreadsheet: `=12.50*3` or `=20+5.50` (a
  phone's number pad may not have the `=`).
- The right panel lists every envelope's balance as you go.

**Import a file from your bank.** Download a CSV file of an account's
transactions from your bank's site, then drop it on this page or choose it
with **Import CSV** (also on a phone).

1. The first time, tap the account it is for. If the three transactions shown
   look wrong, **Fix the columns** says which column is which, how dates are
   written, and swaps money in and out for cards that list purchases as
   positive.
2. Check the last screen. It says what the account's balance will be, and
   whether that matches your bank when the file has balances. Tap an envelope
   for each place the app doesn't know (**More** has them all, with a search),
   or **Leave out** if you don't want its transactions. If something may be
   here already, say whether it's the same one. **See every transaction** lets
   you change any envelope and untick what you don't want.
3. Press **Add**. **Undo** takes the whole import back. If the file has a
   paycheque from this month, the app says so and asks once whether to fill
   your envelopes with it. **Not now** leaves them as they are.

The app remembers each bank's file and where things went, so the next one goes
straight to the last screen. What you left out isn't remembered: add the same
file again to get it back. What is already here is left out, so
overlapping files are fine, and a pending transaction that the file has
stops being pending. If a bill you entered ahead comes in at a slightly
different amount, the app asks whether it's the same one, and gives it the bank's
amount. At most 500 transactions at a time. The file itself
isn't kept.

**Older transactions don't change today's balance.** Your starting balance
already includes everything from before the day you entered it. When you add,
change or delete a transaction from before that day, the starting balance is
corrected to match, and a message says so: the account's balance hasn't
changed, and by how much the starting balance did. For imported ones the envelopes stay as
they are too: a transfer called "Imported history" covers each month's
spending from Available to Budget. One typed by hand still comes out of its
envelope.

**Fill and paste** work like a spreadsheet, on a computer with a mouse (not a
touch screen or phone). Drag across cells to select a range, then drag the
small square at its corner to fill the cells below, press Ctrl+D to fill down
or Ctrl+R to fill right, or paste copied cells with Ctrl+V (from this table or
a spreadsheet). They reach only the rows on the current page, and skip rows
being edited or not yet saved. Anything that didn't apply is listed in a
message, for example "3 values didn't apply: Envelope not found (2)". A fill
or paste is one step to undo.

**Charts:** the **Chart** button (not on a phone) opens a panel to pick a chart
type and what to compare, such as spending per envelope or per month. First
group the rows by that column from its menu; the chart then follows the
grouping. The chart appears above the table and **Close chart** removes it.
Charts aren't saved. On a phone, ask the assistant to draw one.

![Transactions](images/transactions.png)

## Envelope Transfer

Every move of money between envelopes. **Got Paid** fills every envelope
from Available to Budget in one click when a paycheque arrives: each gets its
monthly budget divided by the paycheques left this month, never more than it
still needs. Add a row by hand to move money yourself, for example from
Vacation to an overspent Groceries. Tick **Extra** on a transfer that
shouldn't count towards the month's budget (a one-off top-up), so Got Paid
doesn't hold it back next time. As on Transactions, tick rows and use
**Delete selected** to delete several (not on a phone; Undo brings them
back), and **Search transfers** and **Export CSV** work the same.

### How Got Paid divides your pay

Got Paid works out, for each envelope, what it still needs this month:

1. Its monthly budget (see Budget Config) minus what was moved into it
   already this month, taking out what was moved out. Moving money between
   envelopes by hand counts as budgeting, so Got Paid doesn't add that money
   again. A transfer ticked **Extra** is left out of this sum.
2. That shortfall is divided by the paycheques left this month. Your pay
   frequency, set in Budget Config, says how many there are in a month: one
   for monthly, two for semi-monthly or bi-weekly, four for weekly. Each Got
   Paid this month uses one up (its transfers are memoed "Auto Transfer 1",
   "Auto Transfer 2"...); once none are left, an envelope gets its whole
   shortfall. With your next payday set in Budget Config, a payday you missed
   is used up too, so the next Got Paid catches up.

An envelope never gets more than it still needs. One that is already full or
over its budget gets nothing, and hidden envelopes are skipped. So the first
paycheque of a month with two fills half of each envelope's budget, and the
second fills the rest, however much you moved by hand between them.

The button's tooltip shows how much Available to Budget needs to hold. If it
holds less, Got Paid asks "Available to Budget is short ... Transfer
anyway?" and goes ahead only if you choose **Transfer anyway**; Available to
Budget then goes negative. The whole Got Paid is one step to undo.

![Envelope Transfer, after a Got Paid](images/envelope-transfer.png)

### Months with three paycheques

Paid every two weeks, you get a third paycheque in two or three months a year
(paid weekly, a fifth one in four or five). Your envelopes are full after the
second, so that one is extra. Settings > Budget Config asks what you want to do
with it, beside your pay:

- **The third is a bonus:** your Monthly Income is two paycheques, so your
  envelopes never count on the third. When it comes, all of it is yours to
  use. New budgets start this way.
- **Count it in my budget:** your Monthly Income is the average over the year,
  so you can budget a bit more each month. Other months then bring less than
  your envelopes take, and the app says how much to keep in Available to
  Budget until the next extra paycheque.

When you add the extra paycheque, the app shows what to keep, if anything, and
what is **Free to use**. Type an amount beside any envelope to **give it a
job**, or leave it in Available to Budget. What you move is ticked Extra, and it
is one step to undo.

## Calendar

Your bills by day, and whether the money for them is there.

![Calendar](images/calendar.png)

- **At the top:** what is due before your next payday, and what is still due
  this month. Without a payday in Budget Config it is the next two weeks.
- **The month:** grey with a tick is paid, orange is one you entered ahead, and
  a dashed one (✨) is expected, because it comes back regularly. Red means its
  envelope doesn't have enough yet and payday comes later than the bill. Paydays
  are green. On a phone each shows its amount: tap it for the rest.
- **Next 30 days:** the same as a list, with what each envelope has for its
  bill. **Cover** moves what is missing into the envelope. On an expected bill,
  the tick adds it as pending on its date and the ✕ leaves it out, as on
  Transactions.

A bill is expected once it has come three times or so; one that doesn't come
back regularly shows when you enter it for a later day. The expected ones follow
**Suggested transactions** in Settings › Display and updates: with those off,
only what you entered is here.

## Spending

Where the money went. Pick the month at the top right, and how far back to look
from it: that month alone, 3 months, the year so far, or 12 months.

![Spending](images/spending.png)

- **At the top:** what came in, what you spent, and what you kept.
- **Where it went:** each group's part of what you spent, and how that compares
  with its budget for the same time. Choose a group to see its envelopes, an
  envelope to see which vendors the money went to, then a vendor to see its
  transactions. The names above the chart (or your browser's Back) take you up
  again.
- **Spent by month:** 12 months side by side, each split by group in the same
  colours, so you can see what made a month expensive. With a group open it's
  split by envelope, and with an envelope open by vendor. The dashed line is the
  monthly budget as it is today.

A refund makes the spending smaller. Moving money between accounts or between
envelopes isn't spending, so putting money away in a savings envelope counts as
kept until you spend it.

## Account Reports

Money in and out of each account per month, and each account's balance over
time. Exclude envelopes (Account Transfer, say) to see real spending only. For
what you spent it on, see Spending.

![Account Reports](images/account-reports.png)

## Net Worth

Everything you own and owe, month by month. Your budget accounts are counted
automatically. Add other things (an RRSP, a car, a loan) under **Settings**
on this page (the same list is in Settings > Net Worth), then **Add Entry** with their value now and then; each keeps
its latest value until you enter a new one (enter 0 when something is sold or
paid off). Debts count against your net worth with or without a minus sign.
Drag across the chart to see how much your net worth changed between two
months. With some items hidden (click them in the legend), it shows the
change in the items still shown.

![Net Worth](images/net-worth.png)

### Loans that work themselves out

You don't have to type a mortgage in every month. Mark it as a loan and its
balance goes down by itself, one payment at a time. It's optional: anything you
don't mark works as before.

**Set it up** in Settings > Accounts: **Add Account**, then **Loan** as its
type. (Or in this page's **Settings**, with the calculator button beside
something you owe.) Say whether it's on Net Worth already, what kind of loan it
is, what you owe, the rate, the payment and the next payment's date. What you
owe can be from a statement: give the statement's date, and the app takes off
the payments since. (If Net Worth has a newer balance for it, the app works from
that one.) If your payment includes property tax or insurance, leave that part
out. A line of credit you're only paying down works too. One you still borrow
from doesn't, since the app can't see what you borrow: keep that as an ordinary
account.

A **Loans** list then shows on this page, with what you owe on each and about when
it's paid off. Choose one to see where your last payment went and what paying
more would do.

**Check it now and then:** choose the loan, then **Check the balance**, and type
what your lender says, today or on a statement's date. A small difference is
normal, since lenders round and time things their own way. The app carries on
from your number, which is saved as an entry like any other. A large difference
usually means the rate or the payment changed: change it with **Edit loan**.
That also changes the past months the app worked out; the balances you typed
stay.

**Edit loan** also has **Stop working out its balance**: the loan stays on Net
Worth at its latest entry. The payments themselves are transactions in your
budget, as before; a loan here doesn't touch your envelopes.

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

**The value chart** shows stacked accounts or a line per account, over a
week, 1, 3 or 6 months, the year so far, a year or everything. The line above
it says what you gained over that time, dividends included, without the money
you put in or took out. Drag across the chart to see the change over any
span, which does count that money. To look further back, use the arrows beside
the dates: they show the same range just before or after (the week before,
the month before). Or choose the dates to pick the day it ends on in a
calendar, where **Today** comes back. **By holding** shows each holding instead
(the six largest, the rest as Other, and cash), in its colour from the
allocation chart.

**One holding**: click its name in the holdings (on a phone, tap its card),
its slice of the allocation chart or its name in the chart's legend. It shows
the holding in all your accounts added up, or in the one you pick: its value,
gain, average cost, realized gain, dividends and total return (the three
together), a chart, and its activities. The back arrow returns to all
holdings. The chart has two sides:

- **Price** is the stock's own price, from Yahoo as you look: today every
  five minutes (**1D**), the week, 1, 3 or 6 months, the year so far, a year
  or five. It's green when the price is up over that time and red when it's
  down, and the dotted line is where it started. Your average cost shows as a
  dashed line when it's in range.
- **Value** is what your shares are worth against what you put into them,
  green while it's up and red while it's down.

Both have a mark on each buy and sale (hover one to see the trade), dragging
across either shows the change over that span, and the arrows and calendar go
back in time as on the value chart. Prices within a day go back two years,
every five minutes for the last two months and hourly before that.
Holdings you've sold all of are listed under **Sold**, with their realized
gain and dividends.

![One holding: its price over a year, with a mark on each buy](images/portfolio-holding.png)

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

## Undo

The arrows in the top bar undo and redo your last changes on any page
(Ctrl+Z, Ctrl+Shift+Z): edits, added and deleted rows, a whole paste or a
Got Paid as one step. It covers Budget Config (a deleted envelope comes back
with its balance), Accounts, Vendors, Net Worth, Portfolio activities and what
the assistant changed. Hover to see what the step was.

To take back one change and keep the later ones, press the small arrow beside
Undo. It lists your recent changes, newest first, each with its own Undo: undo
a CSV import, say, and keep the envelopes you filled after it. If a later
change depends on one, the list says which to undo first. What you undid is
listed above them, each with its own Redo, until you make a new change.

The history isn't kept when you
reload the page, and a step is dropped if someone else changes the same row.
Removing users and passkeys can't be undone.

## Hiding amounts

The eye button in the top bar (in the account menu on a very narrow phone)
hides every amount, for using the app in public or sharing your screen:
balances, transactions, budgets, Net Worth, the Portfolio's values and share
counts, and the amounts on charts all show as $••••. Percentages, prices per share, names, dates, the green and red colours
and the shape of the charts stay. Choose it again to show the amounts. It's
saved on this device only, so it's still on after a reload, and it's also a
switch in Settings > Display and updates.

A field you're editing shows the real number, and so do copied cells, pasted
values and exports, so they still work. The budget assistant's chat isn't
covered: its answers and charts show real amounts.

## Settings

Settings is a list of sections in three groups: Budget (Budget Config, above,
Accounts, Vendors and Net Worth), Household (Users and passkeys, below, and Connected
apps) and This app (Assistant, below, Display and updates, and Backups,
below). On a computer
the list sits beside the open section; on a phone Settings opens on the list,
and the arrow at the top of a section goes back to it.

**Accounts** lists your budget accounts, loans and investment accounts in one
table, budget accounts first. **Add Account** adds a row: a name, a
**Starting Balance** (what's in it today; for a budget account that money goes to
Available to Budget) and a **Type**. The type is **Everyday** for chequing, savings, cash and
cards, **Loan** for a mortgage or another loan whose balance the app works out
(see Loans that work themselves out, above), or **Investment** for an account of
trades rather than purchases. Pick it on the new row: once saved, an account's
type can't change. A loan's row opens its own window to edit it. A saved investment account's
starting balance is a Deposit you edit in the Portfolio. **Hidden** leaves an
account out of the balances on the Accounts panel. **Net Worth** shows which
Net Worth item an investment account is linked to. On an investment account's
row, **Net Worth link** and **Funding envelope** are the two actions described
under Portfolio. **Delete** removes an account; it keeps its history, its name
gets "(deleted)" so you can reuse the name, and Undo brings it back. An
account that is linked to Net Worth must be unlinked first.

**Vendors** is the list the Vendor column of Transactions offers. **Add
Vendor**, rename one in place, or delete one.

**Net Worth** is the list of what you own and owe that the Net Worth page's
**Settings** button opens: which budget accounts count, and your assets and
liabilities, which you can add, rename, hide or delete.

**Display and updates** sets how the app looks. **Theme** is Light, Dark or
System (follows the device), and **Row density** the height of the rows in
every table, both on this device only, as is **Hide amounts** (see Hiding
amounts, above). **Colours** are saved to your
account, so they follow you to every device and each person in the household
has their own: an **Accent** (green to start with; pick a
swatch, or mix **Your own colour** with the **Hue** and **Depth** sliders; a
colour too light to read is adjusted a little), **Side panels** (neutral, or
tinted with the accent) and the **Top bar in dark mode** (grey or the
accent). The app changes as you choose, and so does the logo inside it (the
icon on your home screen or desktop stays green); **Reset colours** puts back the
green. Money stays green and red whatever you choose. **Open the sample
budget** goes back to the made-up household from the welcome's look around;
your own budget stays as it is. **Suggested transactions** sets how far ahead
Transactions suggests your regular bills and pay (a week, two weeks or a
month), or turns them off, for everyone using this budget, and lists what is
never suggested, with **Suggest again**. Tables and charts remember what you changed (a column's
width, order, whether it's hidden or pinned; a chart's switches such as its
legend), per device, so your phone and your computer
each keep their own.
Filters, sorting and grouping aren't remembered. Under **Saved layouts**, tick
the tables and charts to put back to their defaults and choose **Reset
selected**. **Updates** turns the check for new versions on or off (the
server asks every hour; **Check now** asks at once) and, on an install that
has them, automatic updates at night. There, or in the box the version in the sidebar
opens when a new one is out, **Update now** installs it at once: the budget
is unavailable for a few minutes, a backup is made first, and the page
reloads by itself when it's done. After any update, a message at the bottom
says "A new version of the app is ready"; choose **Reload** to use it. Until
then the app keeps the version it opened with, so nothing changes while
you're working.

**Connected apps** (shown when the server has it turned on) lets other AI
tools use your budget over MCP. To connect Claude Code, run this once in a
terminal, with your site's address:

    claude mcp add --transport http budget https://<your site>/mcp

Then type `/mcp` in Claude Code, choose the budget and sign in: your browser
asks you to approve the connection. To let an app look but not touch, turn
on **Read only** there before **Allow**: it can then read your budget and
fetch the newest market prices for your Portfolio, but the server refuses
any change. To give it more later, revoke it and connect again. An app that
only reads stays connected for up to a year, as long as it's used at least
once a month; one that can change the budget usually asks you to sign in
again after a week. The section
then lists the app and whether it reads (read only) or also changes the
budget. **Revoke** ends its
access (a token it already holds stops working within 10 minutes). Claude
Code asks you before it makes a change, by its own permission settings.

## Backups

The server makes a backup of the budget every night and keeps them for a
year (fewer as they get older). They live on the server, so a dead disk
would take them with the budget. Settings > Backups lets you keep copies
elsewhere.

First, **Set a passphrase** for the household (at least 12 characters, and
anyone in the household can change it). Every copy that leaves the server is
encrypted with it, so a lost phone or a file left in a Downloads folder gives
nothing away. **Write it down somewhere safe**: without it those copies can't
be put back. The backups on the server itself don't need it.

**This device** keeps encrypted copies of the newest backup, one a week
older and one a month older, while a passphrase is set: each time the app
opens (every few hours at most) it checks for a new one, without asking.
That happens on every phone and computer that opens the app, so if the server
is lost, any of them still has the budget. **Keep copies on this device**
turns it off here (and deletes them); **Copy now** checks at once; **Save to
a file** gives you one as a file. The copies live in the browser's storage
for the app, so clearing the site's data or uninstalling the app removes
them. **Copies on devices** lists every device in the household with copies,
and warns when none has one from the last week. After a reinstall, the old
budget's copies stay apart as "copies of another budget" until you delete
them, so opening the new, empty budget never replaces them.

**Backups on the server** says when the last backup was made (or that it
failed), then lists them, newest first; **Download** saves one
to this device as an encrypted file (`.sql.gz.enc`). Someone with the
passphrase can turn it back into the plain backup with
`node scripts/decryptBackup.js <file>` in the app's `eb-backend` folder. A
backup holds the whole budget, but not who is signed in: after a restore
everyone signs in again with their passkeys.

**Restore** puts a backup back: one of the server's, a copy on this device,
or a file (**Restore from a file…**). It asks for the passphrase and for
"restore" to be typed, makes a backup of the budget as it is now first (so a
restore can be undone the same way), and takes a minute or two; everyone is
signed out and signs in again with their passkey. If loading the backup
fails, the budget stays as it was and the section says why. On a new
install, the first screen has **Restore a backup instead**, for a file saved
from Settings > Backups (it needs the setup code, like creating the first
account).

**Moved to a new address?** Passkeys only work at the address they were made
at. When the restore is done, the sign-in screen asks: choose **I'm at a new
address**, pick your name and make a new passkey, within an hour of starting
the restore and in the same browser tab. Then make a **Reset link** for
everyone else in Settings > Users and passkeys. If the hour is over, restore
again, or have whoever runs the server run
`docker compose exec backend node scripts/resetLink.js "<your name>"`
for a link that makes a new passkey.

**When the server can't be reached** (it's turned off, Docker isn't running,
or this device is offline), the app says so instead of showing a page, lists
what to check, and comes back by itself once the server answers. The same
screen lists this device's copies with **Save to a file**, without signing
in, so you can still take the budget off the device while the server is gone.
If the app loses the server while it's open, a note at the top of the page
says so after a few seconds; changes made then aren't saved.

## Users and passkeys

Everyone in your household can share the budget. In Settings > Users and passkeys,
**Invite someone** makes a link (it works once, for a day): send it to them,
and it gives them their own account, sharing the budget with you. Someone
who lost their passkey gets a
**Reset link** (it works once, for an hour); using it replaces their old
passkeys and signs them out elsewhere. **Remove** takes someone out of the
household; the budget itself doesn't change. **Your passkeys**, further down the
page, lists your own: add one for another device or a security key,
give them names, and remove one you no longer use (not your only one);
devices that signed in with a removed passkey are signed out. None of this
can be undone.

**Sign in with another device** gets you in on a device that doesn't have
your passkey, such as a new phone or a computer at work. You need a device
where you're signed in:

1. On the new device, open the sign-in page and choose **Sign in with another
   device**. It shows a QR code.
2. Scan it with the camera of the phone or tablet where you're signed in. On a
   device without a camera, choose **Sign in another device** in Settings >
   Users and passkeys and type the short code under the QR code.
3. Choose **It's my device** to stay signed in there, or **Just this once** on
   someone else's: that signs out by itself after 12 hours, and can't invite
   people, add passkeys or connect apps. Then confirm with your fingerprint,
   face or screen lock.
4. Type the 6 digits it shows on the new device, within 2 minutes.

Only do this for a device in front of you. If someone sends you such a QR code
or asks you for the 6 digits, choose **Not me, stop**: they would get into your
budget. **Other devices**, in Settings > Users and passkeys, lists the devices
signed in this way that have no passkey of their own, each with **Sign out**.

**Delete my account**, at the end of the page, removes you, after your passkey
confirms it. If others share the budget, only your account goes, with your
passkeys, assistant chats, the notes you wrote and your connected apps; the
budget stays, and the server's older backups hold your account until they
expire (up to 13 months). If you are the only one, **the whole budget is
deleted**, and the server's backups of it 30 days later; save a backup to a
file first (Settings > Backups) if you may want it back. Nobody can start a new
budget on that server until whoever runs it sets a new setup code.

## The budget assistant

Once a model is set up (README, "The budget assistant"), the robot button in
the top bar opens a chat. The first time, it says which AI service your
messages go to, with the parts of your budget it needs to answer them; nothing
is sent until you choose **OK, let's go**. It asks again if you switch to a
model from another service. Ask about your budget ("Which envelopes are
overspent?", "Where did my money go this month?"), attach or paste a photo of
a receipt (long or wide screenshots are fine; they are sent in pieces), or
ask it to add or change things. Changes wait for your **Approve** (or
**Approve all**), and each one can be undone from the top bar like your own
(in the Portfolio, prices and links can't, as when you change them yourself).
Give it a bank statement, as a photo, a CSV file or pasted lines, and it
leaves out what the account already has.
When it needs you to choose (which envelope a purchase belongs in, say), it
asks on a card with a few answers to tap, and marks the one it recommends.
A few questions can come together, one after the other ("1 of 3"), and some
take several answers: tick them, then **Send**. If none of
them fits, type your own answer in the message box.
It can also open a page with a filter set, or draw a chart. It sees your
suggested transactions (✨ on Transactions) too: ask which bills are coming up,
or say "add this week's bills except hydro" or "never suggest the gym
membership". It knows which
page you're on and whether the chat covers it (on a phone) or sits beside
it, and can read the table on your screen when you ask about "these" rows;
before taking you to another page it asks, unless you asked to see
something or **Ask before changes** is off. It reads this guide to answer
how something in the app works.

If an answer is wrong or offensive, the flag under it opens **Report this
answer**. The answer is sent along unless you uncheck its box, since it can have
amounts in it.

The panel's header has **New chat**, the list of your past **Conversations**
(reopen, rename or delete one; they are saved), the cost so far if your
models have prices, and a settings menu with **Ask before changes**: turn it
off and the assistant makes changes without waiting for your **Approve**
(each is still an undo step). With several models set up, a picker beside the
message box chooses one for the next message. You can attach CSV files
(a bank export, for instance) as well as images, and images only when the
chosen model accepts them.

Settings > Assistant has the providers and models. **Add provider** takes a
name, the kind (Anthropic, or OpenAI-compatible for OpenAI, Ollama or Azure),
a base URL for the latter, an API key and the models to offer, with optional
prices per million tokens. A key is stored encrypted and never shown again;
leave the field empty to keep it. If the server has a model of its own it is
listed first. Below the providers is **Memory**: notes it keeps between
chats, with a switch to turn it off. **Household** notes are about the budget (how an envelope is used, when
you're paid, yearly bills) and everyone's assistant knows them; **Personal**
notes are about how you like help, and only yours knows them. Each note says
which it is and who added it, and you can edit, share, delete or turn off
memory there. Your chats stay your own.

With a Claude model, or an OpenAI model on Azure, the assistant can also
**search the web** when you ask about something outside your budget ("What
does XEQT hold?", "Why did Apple drop today?"), instead of answering from
memory. A card shows what it searched for, and the pages it used are listed
as links under its answer. Other models (Ollama, for one) can't search and
say so. The assistant is told never to put amounts or names from your
budget in a search. The provider charges for each search (about a cent),
which the cost in the panel's header includes. **Search the web** in
Settings > Assistant turns it off for everyone in the household.

## Send feedback

Something confusing, broken or missing? **Send feedback**, above Settings in
the menu, takes your comment straight to the team that makes the app. Say
whether something's wrong or it's an idea, and write it the way you'd say it.
The form shows what is sent along: who you are, the page you were on, and the
app's version and device. Your amounts, envelopes and transactions aren't sent.
If a page shows an error, **Tell us what happened** there opens the same form.

If you run Open Envelopes yourself, nothing is sent from your install. The
button opens a new issue on GitHub, where anyone can read it, so leave out
names and amounts.

## On a phone

The same app, with one card per row. Tap a card to edit it in a full-screen
form, or **+** to add one. In most forms the amount has a button to flip the
sign; a transaction's form asks what happened instead. Install it from the browser's menu ("Add to Home
screen") to open it like an app. Remember that passkeys need the app to be
on HTTPS for a phone to sign in (README, "Using it from other devices").

![Transactions on a phone](images/phone.png)
