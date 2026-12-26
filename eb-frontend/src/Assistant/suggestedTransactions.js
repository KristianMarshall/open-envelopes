// The assistant's list of suggested transactions (list_suggested_transactions,
// browserTools.js): worked out by the Transactions page's own code, so the chat
// and the page always suggest the same ones. Pure.
import { suggestTransactions } from "../Pages/Transactions/suggestions";
import { transactionCardText } from "../Pages/Transactions/transactionCardText";

/**
 * @param {object[]} transactions - every one
 * @param {object} lookups - the Transactions page's loader data
 * @param {import("luxon").DateTime} now
 * @returns {{ daysAhead: number, suggestions: object[], skipped: object[] }}
 *   soonest first. A suggestion's `transaction` is a row for
 *   create_transactions; `skipped` is what was said no to, for good or for a
 *   date that could still be suggested
 */
export function describeSuggestions(transactions, lookups, now) {
  const { daysAhead, refusals } = lookups.suggestionSettings;
  const suggestions = suggestTransactions(transactions, {
    ...lookups,
    daysAhead,
    refusals,
    now,
  });
  // A suggestion stays for a week after its date
  const oldest = now.minus({ weeks: 1 }).toISODate();
  return {
    daysAhead,
    suggestions: suggestions
      .toSorted((a, b) => a.transactionDate.localeCompare(b.transactionDate))
      .map((one) => ({
        suggestionKey: one.key,
        name: transactionCardText(one, lookups).title,
        reason: one.reason,
        amountVaries: one.varies,
        envelope: lookups.categoryMap[one.categoryID].categoryName,
        account: lookups.accountMap[one.accountID].accountName,
        transaction: {
          date: one.transactionDate,
          amount: one.transactionAmt,
          accountID: one.accountID,
          categoryID: one.categoryID,
          vendorName: lookups.vendorMap[one.vendorID]?.vendorName,
          memo: one.transactionMemo || undefined,
          pending: true,
        },
      })),
    skipped: refusals
      .filter(
        ({ suggestionDate }) =>
          suggestionDate === null || suggestionDate >= oldest,
      )
      .map(({ suggestionKey, suggestionDate, suggestionName }) => ({
        suggestionKey,
        name: suggestionName,
        date: suggestionDate,
      })),
  };
}
