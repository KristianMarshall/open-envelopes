// What the Funding envelope dialog says about an envelope before it is
// linked, from the API's preview.
import { DateTime } from "luxon";
import { currencyFormatter } from "../../utils/common";

const month = (isoDate) =>
  DateTime.fromISO(isoDate).setLocale("en-US").toFormat("MMM yyyy");

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * @param {object} preview - the funding preview (`count`, `firstDate`,
 *   `lastDate`, `totalIn`, `totalOut`, `typedDeposits`, `typedDepositTotal`,
 *   `typedWithdrawals`, `typedWithdrawalTotal`)
 * @param {string} accountName - the investment account
 * @returns {{ summary: string, warning: string|null }} the warning is about
 *   typed deposits and withdrawals that may be the same money, null when
 *   there are none
 */
export function fundingSummary(preview, accountName) {
  const first = preview.firstDate && month(preview.firstDate);
  const last = preview.lastDate && month(preview.lastDate);
  const summary = preview.count
    ? `${plural(preview.count, "transaction", "transactions")}, ${
        first === last ? first : `${first} to ${last}`
      }: ${currencyFormatter.format(preview.totalIn)} in, ${currencyFormatter.format(preview.totalOut)} out.`
    : "This envelope has no transactions yet.";

  const typed = [];
  if (preview.typedDeposits)
    typed.push(
      `${plural(preview.typedDeposits, "typed deposit", "typed deposits")} (${currencyFormatter.format(preview.typedDepositTotal)})`,
    );
  if (preview.typedWithdrawals)
    typed.push(
      `${plural(preview.typedWithdrawals, "typed withdrawal", "typed withdrawals")} (${currencyFormatter.format(preview.typedWithdrawalTotal)})`,
    );
  const warning = typed.length
    ? `${accountName} already has ${typed.join(" and ")}. Delete any that are also in this envelope, or they count twice.`
    : null;
  return { summary, warning };
}
