# Plaid bank sync plan

Status: planning, on hold. Sandbox test passed; on real accounts only EQ Bank connects,
RBC and CIBC fail at sign-in (see "Bank health on Plaid"). Last updated 2026-11-06.

Import transactions from RBC, EQ Bank and CIBC automatically through
[Plaid](https://plaid.com/docs/transactions/). They land in the Transactions grid
as "needs review", already categorised from the vendor where possible, and one
"Accept all" click approves them. The MVP is about 6–7 days of work.

## Decisions

| Topic | Decision |
| --- | --- |
| Banks | RBC, EQ Bank, CIBC (Canada). All three support Transactions and sign in without OAuth (sandbox test) |
| Plaid account | Existing account with 20 connections. One connection ("Item") = one bank login, so 3 per site |
| Sync trigger | Plaid webhooks (both sites are public), plus a "Sync now" button and a daily fallback sync |
| Import state | Rows come in flagged "needs review", with an "Accept all" button instead of reviewing rows one by one |
| Categorising | Automatic, based on the vendor |
| CSV import | Long-term plan, not in the MVP |

## How it works

```mermaid
flowchart LR
  A[Settings: Connect bank] -->|Plaid Link pop-up| B[Backend stores encrypted access token]
  B --> C[Map Plaid accounts to app accounts]
  W[Plaid webhook SYNC_UPDATES_AVAILABLE] --> S
  N[Sync now button / daily timer] --> S
  S[/transactions/sync with saved cursor/] --> I[Insert, update or delete rows]
  I --> G[Transactions grid: needs review]
  G -->|Accept all, or edit a row| R[Reviewed]
  R -->|learn vendor → category| V[Vendor rules]
  V --> I
```

1. **Connect a bank (once per bank).** A Settings page gets a "Connect bank" button that
   opens Plaid Link. The backend exchanges Link's public token for an access token and
   stores it encrypted; it never reaches the browser. Each Plaid account is then linked
   to an existing app account (or ignored).
2. **Sync.** Plaid calls `POST /api/plaid/webhook` when there is new data. That route is
   mounted before the auth gate (like `Auth.route.js`) and checks Plaid's signed JWT
   (`Plaid-Verification` header, keys from `/webhook_verification_key/get`). The backend
   then calls `/transactions/sync` with the cursor saved for that bank, which returns
   everything added, modified and removed since last time. A "Sync now" button and a
   daily timer cover missed webhooks.
3. **Import.** Each added transaction becomes a `transaction` row through `tableInsert`
   (so other open sessions update over SSE):
   - amount sign flipped (Plaid: money out is positive; app: spending is negative) and
     rounded to cents (the sandbox returns amounts like `97.66696`)
   - `transactionPending` set from Plaid's `pending`; when a pending charge posts, Plaid
     removes the pending one and adds the posted one with `pending_transaction_id`.
     The existing row is updated in place, keeping any category, vendor or memo you set
   - vendor and category filled in by the vendor rules (below)
   - matched against rows you already typed in by hand (same account, same amount, date
     within 3 days, no Plaid ID yet): the existing row is linked instead of duplicated
   - modified transactions update only the bank's fields (date, amount, pending) and never
     overwrite your category, vendor, memo or review state. Plaid can report every
     transaction as modified at once (a sandbox refresh modified all 311), so this must
     be cheap and skip rows where nothing changed
   - removed transactions delete their row
4. **Review.** Imported rows are flagged "needs review" and highlighted in the grid, with
   a filter to show only them. Editing a row marks it reviewed. "Accept all" marks every
   flagged row reviewed in one request.

### Vendor auto-categorisation

- Plaid gives `merchant_name` (cleaned up, e.g. "Apple" for `APPLE 857979823 NEWKIRK #4`),
  a stable `merchant_entity_id`, and `name` (the raw bank text). In the sandbox, 87% of
  chequing and credit card rows had a merchant name; the rest were payroll, transfers,
  deposits and interest. A `vendorAlias` table maps the merchant ID, or the raw text when
  there is none, to an app vendor; unknown merchants create a new vendor. Sync with
  `options.include_original_description: true` so the bank's raw text is available for
  matching too.
- Each vendor gets an optional default category. An import uses it; with none set, it
  uses the category of that vendor's most recent transaction; with neither, a
  placeholder "Uncategorised" category.
- Optional: Plaid also tags each transaction with a category such as
  `FOOD_AND_DRINK_FAST_FOOD` or `INCOME_SALARY`. A small mapping from those to envelopes
  would categorise vendors seen for the first time.
- Limit: some banks send no merchant at all. Every EQ Bank Card purchase arrives as
  "Merchant Transaction" with no merchant name, location or merchant code (real data,
  below), so those rows can't be auto-categorised and need a manual pick in review.
  Rules must therefore never match on generic texts like "Merchant Transaction".
- Learning: when you change the vendor or category of an imported row, the alias and the
  vendor's default category update, so the next import from that merchant gets it right.

## Data model changes (one migration)

| Table | Change |
| --- | --- |
| `plaidItem` (new) | `plaidItemID`, Plaid `item_id`, institution name and ID, encrypted access token, sync `cursor`, status (ok / needs re-login), last sync time |
| `vendorAlias` (new) | Plaid `merchant_entity_id` or raw text → `vendorID` |
| `account` | `plaidAccountID` (nullable, unique): links an app account to a Plaid account (Plaid types seen: checking, savings, credit card, prepaid, loans) |
| `transaction` | `plaidTransactionID` (nullable, unique) and `transactionNeedsReview` (boolean, default 0) |
| `vendor` | `vendorDefaultCategoryID` (nullable) |
| `category` | an "Uncategorised" category for imports with no match (or reuse an existing one) |

## Configuration

- Backend `.env`: `PLAID_CLIENT_ID`, `PLAID_SECRET`, `PLAID_ENV` (`sandbox` or
  `production`), `PLAID_WEBHOOK_URL`, `PLAID_TOKEN_KEY` (encrypts access tokens), and
  optionally `PLAID_REDIRECT_URI`. Pass them through the docker-compose files.
- OAuth redirect URI: not needed today, since none of the three banks uses OAuth. Keep it
  optional in case a bank switches; it would then be registered in the Plaid dashboard
  for each site.
- Dev site: sandbox keys by default, so the 20 production connections go to prod.
- SDK: `plaid` 51 on npm has a new client (`new PlaidClient({ environment, clientId,
  secret })`, calls like `plaid.transactions.sync()`, responses returned as the body,
  `PlaidError` with `statusCode` and `body`). Older examples online use the previous API,
  now at `plaid/legacy`. Use the new one.

## MVP phases

| Phase | Work | Effort |
| --- | --- | --- |
| 0 | Sandbox test: bank coverage and the data we get back | done |
| 1 | Migration, `plaidItem` storage with encryption, link-token and token-exchange routes, Settings page with Connect bank and account mapping | 1.5 days |
| 2 | Sync: `/transactions/sync` with cursor, add/modify/remove, pending → posted, sign flip, duplicate matching, webhook route and verification, Sync now and daily timer | 2 days |
| 3 | Review: needs-review flag and filter, Accept all, vendor aliases, default categories and learning | 1.5 days |
| 4 | E2E tests with a fake Plaid client, seed data, `AGENTS.md` notes | 1 day |

Total: about 6 days.

## Sandbox test (2026-11-06)

Passed: all three banks are supported and the data has everything the import needs.
Run with Plaid's `user_transactions_dynamic` test login, `plaid` npm 51.0.0.

| Bank | Plaid ID | Transactions | OAuth | Sandbox result |
| --- | --- | --- | --- | --- |
| RBC Royal Bank | `ins_39` | yes | no | 7 accounts, 311 transactions, 18 pending |
| EQ Bank | `ins_122886` | yes | no | Same, once the initial pull finished (first try timed out) |
| CIBC | `ins_37` | yes | no | Same as RBC |

Sandbox data is generic, the same for every bank and in USD, so it shows the format
only. Each transaction has the fields the plan relies on: `transaction_id`, `account_id`,
`date`, `authorized_date`, `amount`, `iso_currency_code`, `name`, `merchant_name`,
`merchant_entity_id`, `pending`, `pending_transaction_id` and `personal_finance_category`.
Accounts come with `type`/`subtype` (checking, credit card, loans) and balances.

Not seen in the sandbox: a pending charge posting. A refresh added 20 transactions and
marked all 311 as modified, but removed none and linked none to a pending one, so the
pending → posted handling is still untested. The scripts are in the session scratchpad,
not in the repo.

## Real data check: EQ Bank (2026-11-06)

Connected one real bank on production through Plaid's Hosted Link (a sign-in page Plaid
hosts, opened from a script, so no app UI was needed). EQ Bank returned 6 accounts and
41 transactions from 2026-08-23 to 2026-11-02 (90 days were requested).

| Finding | Detail | Effect on the plan |
| --- | --- | --- |
| Currency | All CAD, amounts exactly to the cent | None |
| Account types | 5 savings accounts (incl. TFSA, FHSA) plus the EQ Bank Card as `depository/prepaid` | Account mapping must handle `prepaid`; an empty account (FHSA) can be ignored |
| Signs | Money in negative, money out positive, as in the sandbox | Flip as planned |
| Merchant names | None on any row. Card purchases are all "Merchant Transaction"; others are "Interest received", "Transfer from … to …", "Interac e-Transfer received from …", "Card Load", "Cashback". Re-checked the Oct 2026 card purchase (31.64) field by field: merchant name, merchant ID, location, merchant code, website and payee are all empty, and the bank's original description (`include_original_description`) is also just "Merchant Transaction", so EQ itself sends no merchant | EQ card purchases need manual categorising (see vendor section) |
| Dates | That purchase is dated Oct 18 (`datetime` 2026-10-19 01:36 UTC = Oct 18 21:36 Eastern) with no `authorized_date`, though it was made Oct 17 | EQ seems to report the posting date; duplicate matching needs its ±3 day window |
| Plaid category | Present on every row and sensible for transfers and interest; card purchases all `GENERAL_SERVICES_OTHER_GENERAL_SERVICES` | Useful for transfers/interest only |
| Transfers between EQ accounts | Show up twice, once in each account (+500 / −500) | Both sides import as separate rows, matching how a transfer between two app accounts looks today; check this during review |
| Card interest | Each month a "Interest Payout received" (+) and "Account closed received" (−) pair of the same amount on the card, plus "Interest earned on EQ Card" in savings | Noise rows on the card that net to zero; a later "ignore" rule could skip them |
| Pending | None (EQ posted everything) | Pending → posted still unverified |

Still to check:
- **RBC or CIBC on production:** EQ's feed is sparse, so it says nothing about merchant
  names at the big banks, which is where vendor auto-categorisation matters.
- **Pending → posted:** a re-sync in a day or two will show whether new pending rows post
  and link back. The EQ connection is kept until then (token in the session scratchpad
  only), then removed.

## Bank health on Plaid (2026-11-06)

Plaid's live status per bank (`/institutions/get_by_id` with `include_status`), measured
across all Plaid users:

| Bank | Sign-in | Sign-in success | Transaction updates | Update success |
| --- | --- | --- | --- | --- |
| RBC Royal Bank (`ins_39`) | Degraded since 2026-10-05 | 94% | Degraded | 98% |
| EQ Bank (`ins_122886`) | Degraded since 2026-10-29 | 81% | Degraded | 95% |
| CIBC (`ins_37`) | Degraded since 2026-05-22 | 83% | **Down since 2026-09-22** | **0.5%** |

Sign-in attempts on 2026-11-06 (Plaid Link event log):

| Bank | Result | Plaid error | Meaning |
| --- | --- | --- | --- |
| EQ Bank | Connected | none | Works |
| CIBC (2 tries) | Failed at sign-in | `ITEM_ERROR` / `INVALID_CREDENTIALS` | CIBC rejected the card number and password, though they work on CIBC's site |
| RBC | Failed after the 2-step verification screen | `ITEM_ERROR` / `MFA_NOT_SUPPORTED` | Username and password accepted; Plaid can't complete the 2-step verification method set on this RBC profile |

- RBC may work if the profile's 2-step verification is switched to a method Plaid
  handles (likely text-message codes instead of app approval), then retried. Untested.
- Even after a successful sign-in, CIBC transactions would currently not update. Plaid
  has a long-running known issue (ID 123004) where existing CIBC connections keep asking
  to sign in again.
- None of the three banks uses OAuth on Plaid, so the connections depend on Plaid signing
  in with your credentials, which is what breaks most often. If a bank moves to an
  official API (Canada's consumer-driven banking framework), Plaid would switch it to
  OAuth.

## Open questions and risks

- **Only 1 of 3 banks connects today**, and it's the one without merchant names. Unless
  the RBC retry works, Plaid adds little over a CSV import. Decision before building:
  Plaid-first (if RBC connects), or CSV import as the MVP with Plaid added for the banks
  that work. Both share the same import, duplicate matching, review and vendor-rule steps,
  so that work isn't lost either way.
- **CIBC:** currently not usable for automatic sync (above). Options: wait for Plaid to
  fix it, use the CSV import for CIBC (moves CSV import up from long term), or keep
  entering CIBC by hand. Re-check the status before building.
- **RBC:** blocked by its 2-step verification method (above).
- **Pending → posted:** not observed in the sandbox or in the EQ data (above).
- **Re-login:** banks expire consent from time to time. Plaid sends an
  `ITEM_LOGIN_REQUIRED` webhook; the app needs a "Reconnect" button (Link update mode).
  Planned for the MVP only as a status shown in Settings.
- **Undo:** "Accept all" and imports are not covered by the grid's undo history.
- **Removed transactions you already reviewed:** deleted with the bank's data for now;
  could be flagged instead.
- **Start date per account:** to avoid importing history that was entered by hand, each
  linked account gets an "import from" date.
- **Credit cards:** check that card payments and purchases come through with the right
  signs, since debts are stored as negative.

## Long-term

- CSV/OFX import as a fallback, reusing the import, duplicate matching and review steps.
- Account balances from Plaid for reconciliation and the Net Worth page.
- A page to manage vendor aliases and default categories.
- Reconnect flow (Link update mode) for expired bank logins.
- Rules beyond the vendor (e.g. by amount or memo text).

## Sources

- [Plaid Transactions docs](https://plaid.com/docs/transactions/)
- [Plaid pricing and billing](https://plaid.com/docs/account/billing)
- [Can I use Plaid for free?](https://support.plaid.com/hc/en-us/articles/16194695660311-Can-I-use-Plaid-for-free)
