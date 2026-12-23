// What an envelope's own dialog lists and says for the Dashboard's month. Pure.
import { DateTime } from "luxon";
import { formatMoney, monthlyBudget } from "../../utils/common";

/** The envelope's transactions in the month `endDate` is in, newest first */
export function transactionsOfMonth(transactions, categoryID, endDate) {
  const month = DateTime.fromISO(endDate).toFormat("yyyy-MM");
  return transactions
    .filter(
      (one) =>
        one.categoryID === categoryID && one.transactionDate.startsWith(month),
    )
    .sort(
      (a, b) =>
        b.transactionDate.localeCompare(a.transactionDate) ||
        b.transactionID - a.transactionID,
    );
}

/** "$225.00 of its $450.00 budget moved in", or null without a budget */
export function fundedText(row) {
  const monthly = monthlyBudget(row.categoryBudget, row.timeOpLength);
  if (!(monthly > 0)) return null;
  return `${formatMoney(row["Total Budgeted"] || 0)} of its ${formatMoney(monthly)} budget moved in`;
}
