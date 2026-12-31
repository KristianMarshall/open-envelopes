// What an envelope's own dialog lists and says for the Dashboard's month. Pure.
import { DateTime } from "luxon";
import { formatMoney, monthlyBudget } from "../../utils/common";

/**
 * The envelope's transactions, newest first, in the month `endDate` is in, or
 * in the last few `months` up to it
 */
export function transactionsOfMonth(transactions, categoryID, endDate, months = 1) {
  const last = DateTime.fromISO(endDate).startOf("month");
  const from = last.minus({ months: months - 1 }).toISODate();
  const to = last.endOf("month").toISODate();
  return transactions
    .filter(
      (one) =>
        one.categoryID === categoryID &&
        one.transactionDate >= from &&
        one.transactionDate <= to,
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
