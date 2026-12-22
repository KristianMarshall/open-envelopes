// Knows a bank's file again. An import remembers what the file looked like
// (its shape), the account it went into and how it was read, so the next one
// asks nothing. Pure.
import { columnKind } from "./guessColumns";

/**
 * What a file looks like: its column names, or without them what each column
 * holds.
 */
export function fileShape({ header, rows }) {
  const shape = header
    ? `names|${header.map((name) => name.toLowerCase()).join("|")}`
    : `values|${rows[0].cells.map((_, i) => columnKind(rows, i)).join("|")}`;
  return shape.slice(0, 500);
}

// Without names, a column that is empty this time (no deposits this month)
// can be any kind
function sameShape(a, b) {
  if (a === b) return true;
  if (!a.startsWith("values|") || !b.startsWith("values|")) return false;
  const [left, right] = [a.split("|"), b.split("|")];
  return (
    left.length === right.length &&
    left.every(
      (kind, i) =>
        kind === right[i] || kind === "empty" || right[i] === "empty",
    )
  );
}

/** The remembered files with this file's shape: `[{ accountID, choices }]` */
export const findKnown = (file, remembered) =>
  remembered.filter((known) => sameShape(known.shape, fileShape(file)));

/**
 * Which account a known file is for. Two accounts at one bank have files that
 * look the same, so the accounts themselves decide: the one whose balance is
 * the file's opening balance, or that has some of its transactions already.
 *
 * @param {object[]} rows - From toRows
 * @param {{ opening: number } | null} balance - From fileBalance
 * @param {number[]} knownIDs - The accounts files like this went into before
 * @param {{ accountID: number, balance: number, transactions: object[] }[]}
 *   accounts - Every open account
 * @returns {number | null} null when it has to be asked
 */
export function pickAccount(rows, balance, knownIDs, accounts) {
  const onlyBest = (scores) => {
    const best = Math.max(...scores.map(({ score }) => score));
    const found = scores.filter(({ score }) => score === best);
    return best > 0 && found.length === 1 ? found[0].accountID : null;
  };
  // The balance continues where the account is now: nothing else fits as well
  if (balance?.opening) {
    const continues = onlyBest(
      accounts.map((account) => ({
        accountID: account.accountID,
        score: Number(account.balance === balance.opening),
      })),
    );
    if (continues) return continues;
  }
  const shared = onlyBest(
    accounts.map(({ accountID, transactions }) => {
      const has = new Set(
        transactions.map((t) => `${t.transactionDate} ${t.transactionAmt}`),
      );
      return {
        accountID,
        score: rows.filter((row) => has.has(`${row.date} ${row.amount}`))
          .length,
      };
    }),
  );
  if (shared) return shared;
  // A balance that fits no account: with others to choose from, ask
  if (balance && accounts.length > 1) return null;
  return knownIDs.length === 1 ? knownIDs[0] : null;
}
