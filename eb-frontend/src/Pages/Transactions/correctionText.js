// Says which starting balances a transaction from before its account's balance
// was entered corrected (the API's `corrections`).
import { DateTime } from "luxon";
import { formatMoney } from "../../utils/common";

const dayText = (date) =>
  DateTime.fromISO(date).toLocaleString({
    month: "short",
    day: "numeric",
    year: "numeric",
  });

/** @param {{ accountName, amount, balanceDate }[]} corrections - At least one */
export const correctionText = (corrections) =>
  corrections
    .map(
      ({ accountName, amount, balanceDate }) =>
        `${accountName}'s balance hasn't changed. This is from before ${dayText(balanceDate)}, when you entered that balance, so the starting balance went ${amount > 0 ? "up" : "down"} by ${formatMoney(Math.abs(amount))} to make up for it.`,
    )
    .join(" ");
