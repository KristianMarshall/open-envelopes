# Got Paid rework

**Status: shipped** (2.9.0). Summary in AGENTS.md, "Got Paid, monthly budgets and Extra transfers".

Agreed 2026-11-07. Builds on the Got Paid undo work (one undo step per click,
SSE events, new rows shown at the top).

## What Got Paid is for

Splits each envelope's monthly budget across the month's paychecks, so a
paycheck doesn't have to be typed into every envelope. The pay frequency is
the period set on Available to Budget (Bi-Weekly → `FLOOR(26 / 12)` = 2
paychecks a month). Each click sends every envelope its shortfall for the
month (monthly budget minus what was moved in this month, Extra excluded)
divided by the paychecks left; the last paycheck takes the remainder, so
rounding comes out exact. Logic: `eb-backend/db/AutoCatTrans.sql`, used by
`autoCatTransfer` (preview, tooltip total) and `autoCatTransferInsert`.

## Changes

1. **Clicks past the month's paychecks only top up shortfalls.** Today the
   paychecks left go negative, which flips the sign and sends envelopes that
   are already over budget their overage again on every click (the dev copy:
   clicks 4–6 in Nov 2026 each sent $15 to Alcohol and $138.50 to Parking).
   When no paychecks are left (3rd paycheck of a 3-payday month, or a stray
   click), send each envelope its full remaining shortfall; never more than
   the shortfall, never to an envelope that is full.
2. **Envelopes with money moved out this month are included.** Drop
   `HAVING totalBudgeted >= 0`, which leaves out an envelope whose net
   transfers this month are negative, so it gets nothing.
3. **Skip hidden and deleted envelopes** (`categoryHidden`, `categoryDeleted`).
4. **Use the user's local date.** The SQL uses `CURDATE()` on the database
   server, which runs in UTC: after 7 pm Eastern a click is dated tomorrow,
   and on the last evening of a month it counts toward the next month. The
   browser sends its local date (`yyyy-MM-dd`) for both the preview and the
   insert; the backend validates it and uses it for the transfer date and the
   month. (Other `CURDATE()`/`NOW()` uses: log any that matter in
   KNOWN_ISSUES rather than changing them here.)
5. **Confirm when Available to Budget is short.** If its balance is below the
   click's total, show a dialog ("Available to Budget has $X; Got Paid needs
   $Y. Transfer anyway?"). No dialog when it covers it.
6. **One click at a time.** Disable the button while a Got Paid is running.
7. **Envelope budgets resolve to monthly.** An envelope's Frequency (Budget
   Config) says what period its budget is for, so a yearly bill can be typed
   as the yearly amount. Monthly equivalent = `categoryBudget * timeOpLength
   / 12` (Yearly ÷ 12, Bi-Weekly × 26/12, Weekly × 52/12, Daily × 365/12);
   no frequency means monthly. Got Paid (insert, preview and tooltip total)
   uses the monthly amount. Budget Config shows it in a read-only "Monthly"
   column next to Budget. Bill Date is unchanged.
8. **"Extra" becomes a checkbox.** New column `catTranExtra BOOLEAN NOT NULL
   DEFAULT 0` on `categoryTransfer` (migration + `schemaVersion` bump, and
   `setupDatabase.sql` for new databases). The migration sets it for every
   transfer whose memo starts with "Extra" (the dev copy: 165 "Extra" and 3
   like "Extra - Hair Cut", which today do count toward Got Paid because they
   aren't an exact match); memos stay as they are. Got Paid excludes
   `catTranExtra = 1` instead of matching the memo. Envelope Transfer gets an
   editable "Extra" checkbox column; it is saved, undoable, exported to CSV
   and sent in SSE events like any field.

Unchanged by decision: moving money between envelopes counts as budgeting
(moving $50 from Groceries to Dining shrinks Dining's next share and refills
Groceries).

## Tests

- Unit-level checks through the API with the fixed clock (`TEST_NOW`
  2022-12-20): a 3rd click with a full envelope sends nothing to it; an
  over-budget envelope never gets money; an envelope with a transfer out this
  month still gets its shortfall; hidden/deleted envelopes are skipped; a
  yearly envelope gets budget ÷ 12 split across the month's paychecks; an
  Extra transfer doesn't count; the date sent by the browser is used.
- UI: the Extra checkbox (toggle, save, undo), the Monthly column in Budget
  Config, the confirmation dialog when Available to Budget is short, the
  button disabled while running.
- Seed (`tests/fixtures/seed.sql`): move "Extra" memos to the new column; add
  a yearly envelope if needed. Re-record affected snapshots, scoped.
