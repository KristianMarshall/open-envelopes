# The Google Play page

The text and pictures to paste into Play Console, under **Grow users > Store
presence > Main store listing**. How to publish, and the answers to the forms:
[docs/ops/google-play.md](../../docs/ops/google-play.md). No prices and no way
to buy anything: the app sells nothing.

Keep the curly apostrophes (’): Play Console turned straight ones into `&#39;`.

**App name** (30 characters at most)

```
Open Envelopes: Budget
```

**Short description** (80 at most)

```
Spend without the guilt: an envelope budget that always shows what’s left.
```

**Full description** (4,000 at most)

```
Open Envelopes is an envelope budget for your household. When you get paid, your money goes into envelopes: rent, groceries, the car, the holidays. Before you buy something, you look at the envelope, and you know if you can.

EVERYDAY
• See what’s left in every envelope at a glance
• Add a purchase in a few taps, or import your bank’s CSV file
• Tap Got Paid, and your paycheque is shared out over your envelopes
• Overspent? Cover it from another envelope, or undo anything you did

THE BIGGER PICTURE
• A calendar of your bills, with what’s due before the next payday
• Where your money went, by group, envelope and shop
• Your net worth, month by month
• A place to keep track of investments you hold elsewhere. You type them in: the app doesn’t buy, sell or give advice

TOGETHER
• Everyone in your household shares one budget, each with their own sign-in
• Changes show up on everyone’s phone right away
• Sign in with a passkey: your fingerprint, face or PIN, and no password

AN ASSISTANT, IF YOU WANT ONE
• Ask where your money went, or have it add a receipt
• It asks before it changes anything, and tells you which AI service your questions go to before you send the first one
• It can be wrong, so you can report any answer

YOUR DATA STAYS YOURS
• No ads, and your data is never sold
• An app lock with your fingerprint, face or PIN
• Hide all your amounts with one tap
• Download everything whenever you like, and delete your account in the app

WHAT YOU NEED
The app opens a budget at its own web address: one you run on your own computer or server, or one that is hosted for you. Open Envelopes is open source, and openenvelopes.ca shows how to set it up. Just looking? Tap Open the demo for a made-up budget you can play with, with no account.

Open Envelopes doesn’t connect to your bank and never moves real money.

Questions or ideas: hello@openenvelopes.ca
```

## Pictures

| File | Where it goes | Alt text |
| --- | --- | --- |
| `icon.png` | App icon (512 × 512) | |
| `feature-graphic.png` | Feature graphic (1024 × 500) | An open envelope with a banknote in it, and the words Spend without the guilt |
| `1-dashboard.png` | Phone screenshots | The dashboard, with what is left in each envelope this month |
| `2-transactions.png` | Phone screenshots | The list of transactions, with four still pending |
| `3-got-paid.png` | Phone screenshots | A paycheque shared out over the envelopes |
| `4-spending.png` | Phone screenshots | A chart of where the month's money went |
| `5-bills.png` | Phone screenshots | A calendar with the month's bills and paydays |
| `6-net-worth.png` | Phone screenshots | A chart of net worth over six months |

The phone screenshots are of the demo's made-up budget. After a change to how
the app looks, take them again with `tests/scripts/store-pictures.js`.
