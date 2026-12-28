// The title of the approval card of create_transactions and
// import_transactions: the assistant's summary
// plus totals worked out here from the rows themselves, so the user checks
// the numbers the import will really add, not ones the model wrote.
// toMuiMessages uses it for their titles.
import { DateTime } from "luxon";
import { currencyFormatter } from "../utils/common";

const shortDate = (date) => DateTime.fromISO(date).toFormat("LLL d");

/** "Import October (87 transactions, $3,240.00 in, $2,915.12 out, Oct 1 to Nov 17)" */
export function importTitle(summary, transactions) {
  // Whole cents, so the sums carry no floating-point noise
  const cents = transactions.map((row) => Math.round(row.amount * 100));
  const incoming = cents.filter((c) => c > 0).reduce((sum, c) => sum + c, 0);
  const outgoing = cents.filter((c) => c < 0).reduce((sum, c) => sum - c, 0);
  // yyyy-MM-dd sorts as text
  const dates = transactions.map((row) => row.date).sort();
  const first = shortDate(dates[0]);
  const last = shortDate(dates[dates.length - 1]);
  const count = `${transactions.length} transaction${transactions.length === 1 ? "" : "s"}`;
  const money = (c) => currencyFormatter.format(c / 100);
  const range = first === last ? first : `${first} to ${last}`;
  return `${summary} (${count}, ${money(incoming)} in, ${money(outgoing)} out, ${range})`;
}
