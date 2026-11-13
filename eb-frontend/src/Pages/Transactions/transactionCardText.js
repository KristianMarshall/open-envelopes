import { shortDate } from "../../utils/common";

/**
 * The two lines of a transaction's list view card.
 *
 * The title is the vendor, else the memo, else the envelope. The details are
 * the date, envelope and account; the envelope is left out when it is already
 * the title. The date comes first: it is on every card and about the same
 * width, so it reads as a column, and a long name is cut off instead of it.
 *
 * @param {object} row - The transaction
 * @param {{ categoryMap: object, accountMap: object, vendorMap: object }} maps - The loader's lookups, by ID
 * @returns {{ title: string, details: string }}
 */
export function transactionCardText(row, { categoryMap, accountMap, vendorMap }) {
  const envelope = categoryMap[row.categoryID]?.categoryName;
  const named = vendorMap[row.vendorID]?.vendorName || row.transactionMemo;
  const title = named || envelope || "No vendor or memo";
  const details = [
    shortDate(row.transactionDate),
    named ? envelope : undefined,
    accountMap[row.accountID]?.accountName,
  ]
    .filter(Boolean)
    .join(" · ");
  return { title, details };
}
