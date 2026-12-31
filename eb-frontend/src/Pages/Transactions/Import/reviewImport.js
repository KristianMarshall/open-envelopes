// What the last screen of an import shows and what it sends: which of the
// file's transactions go in, their envelopes, what is still to choose and what
// the account's balance will be. Pure; the screen keeps the user's answers.
import { DateTime } from "luxon";
import { findDuplicates } from "./findDuplicates";
import { placeLabel } from "./placeName";
import { suggestEnvelopes } from "./suggestEnvelopes";
import { fileBalance } from "./toRows";

export const MAX_ROWS = 500;

const cents = (amount) => Math.round(amount * 100) / 100;
const sum = (amounts) => cents(amounts.reduce((total, n) => total + n, 0));

/**
 * The file's transactions beside what the budget has: a duplicate and an
 * envelope for each. Only depends on the file and the account.
 *
 * @param {object[]} rows - From toRows
 * @param {object} account - The account they go into
 * @param {{ transactions, accounts, categories, vendors }} budget -
 *   `transactions` of every account, newest first
 */
export function matchRows(rows, account, budget) {
  const starts = new Set(
    budget.accounts.map(({ startTransactionID }) => startTransactionID),
  );
  const transactions = budget.transactions.filter(
    ({ transactionID }) => !starts.has(transactionID),
  );
  const duplicates = findDuplicates(
    rows,
    transactions.filter(({ accountID }) => accountID === account.accountID),
  );
  const suggestions = suggestEnvelopes(rows, { ...budget, transactions });
  return rows.map((row, index) => ({
    ...row,
    index,
    duplicate: duplicates[index],
    ...suggestions[index],
  }));
}

/**
 * @param {object[]} matched - From matchRows
 * @param {object} account
 * @param {object[]} transactions - Every account's
 * @param {{ places: Record<string, number>, envelopes: Record<number, number>,
 *   included: Record<number, boolean>, balance: number | null }} answers - What
 *   the user chose: an envelope per place and per row (by index), rows to add
 *   or leave out, and today's balance of a new account
 * @param {string} [today] - yyyy-MM-dd
 */
export function reviewImport(
  matched,
  account,
  transactions,
  answers,
  today = DateTime.now().toISODate(),
) {
  const rows = matched.map((row) => {
    const included = answers.included[row.index] ?? !row.duplicate;
    const categoryID =
      answers.envelopes[row.index] ??
      row.categoryID ??
      answers.places[row.place] ??
      null;
    return { ...row, included, categoryID };
  });
  const added = rows.filter((row) => row.included);

  // The places with nothing suggested, the most frequent first. A place stays
  // listed once chosen or left out, so the choice can be changed.
  const places = new Map();
  for (const row of rows) {
    if (row.duplicate && !row.included) continue;
    if (matched[row.index].categoryID || answers.envelopes[row.index]) continue;
    const place = places.get(row.place) ?? {
      place: row.place,
      name: placeLabel(row.vendorName || row.memo) || "No description",
      rows: [],
      categoryID: answers.places[row.place] ?? null,
    };
    place.rows.push(row);
    places.set(row.place, place);
  }
  const toChoose = [...places.values()]
    .map((place) => {
      const going = place.rows.filter((row) => row.included);
      const counted = going.length > 0 ? going : place.rows;
      return {
        ...place,
        leftOut: going.length === 0,
        count: counted.length,
        total: sum(counted.map((row) => row.amount)),
      };
    })
    .sort((a, b) => b.count - a.count || a.total - b.total);

  const newest = matched.reduce(
    (max, { date }) => (date > max ? date : max),
    "",
  );
  const own = transactions.filter(
    ({ accountID }) => accountID === account.accountID,
  );
  // The balance shown in the app is without pending transactions, as the
  // bank's is. One that the file has isn't pending any more.
  const settled = own.filter(({ transactionPending }) => !transactionPending);
  const posted = rows
    .filter((row) => row.duplicate?.transaction.transactionPending)
    .filter((row) => !row.included)
    .map((row) => row.duplicate.transaction);
  const total = (list) => sum(list.map((one) => one.transactionAmt));
  const current = total(settled);
  const file = fileBalance(matched);

  // A new account gets a balance: the file's last, or what the user says is in
  // it. Everything in the file is from before it. One that has transactions
  // already has a balance, even if no starting one was ever entered.
  const needsBalance = !account.startTransactionID && own.length === 0;
  const amount = file?.closing ?? answers.balance;
  const dayAfter = DateTime.fromISO(newest).plus({ days: 1 }).toISODate();
  const newBalance =
    needsBalance && amount !== null
      ? { amount, date: file || dayAfter > today ? dayAfter : today }
      : null;
  const balanceDate = newBalance?.date ?? account.accountBalanceDate;

  const isHistory = ({ date }) => Boolean(balanceDate) && date < balanceDate;
  const after = newBalance
    ? newBalance.amount
    : sum([
        current,
        total(posted),
        ...added.filter((row) => !isHistory(row)).map((row) => row.amount),
      ]);
  // The bank's balance is from the file's last day, so what the account has
  // from later doesn't count
  const later = total(
    settled.filter(
      ({ transactionDate, transactionID }) =>
        transactionDate > newest &&
        transactionID !== account.startTransactionID,
    ),
  );

  // How far the result is from the bank's own balance; null when the file
  // doesn't say
  const offBy =
    file && !needsBalance ? cents(after - later - file.closing) : null;
  const fromFile = Boolean(file && needsBalance);

  return {
    rows,
    added,
    toChoose,
    maybes: rows.filter(({ duplicate }) => duplicate && !duplicate.sure),
    alreadyHere: rows.filter(
      ({ duplicate, included }) => duplicate?.sure && !included,
    ).length,
    leftOut: rows.filter(({ duplicate, included }) => !duplicate && !included)
      .length,
    history: added.filter(isHistory).length,
    balanceDate,
    asksBalance: needsBalance && !file,
    newBalance,
    postedIDs: posted.map(({ transactionID }) => transactionID),
    current,
    after,
    offBy,
    fromFile,
    // The day the account matched the bank, the file's last: an import that
    // ends on the bank's own balance checks the account (null: it doesn't)
    checkedDate: (offBy === 0 || fromFile) && newest <= today ? newest : null,
    // Envelopes still to choose, a place counting once
    left: toChoose.filter(({ categoryID, leftOut }) => !categoryID && !leftOut)
      .length,
  };
}

/** The import's body for POST /api/transaction/import */
export const importBody = (review, accountID, file) => ({
  accountID,
  balance: review.newBalance,
  postedIDs: review.postedIDs,
  checkedDate: review.checkedDate,
  file,
  rows: review.added.map((row) => ({
    transactionDate: row.date,
    transactionAmt: row.amount,
    categoryID: row.categoryID,
    transactionMemo: row.memo || null,
    vendorName: row.vendorName || undefined,
  })),
});
