// When a new transaction is a paycheque to fill the envelopes from, and what
// the question about it shows. Pure.
import { DateTime } from "luxon";

const AVAILABLE_TO_BUDGET = 1;

/**
 * What came into Available to Budget with these new transactions. Only this
 * month's count: the envelopes are filled for the current month.
 */
export const receivedNow = (transactions) =>
  transactions
    .filter(
      (one) =>
        one.categoryID === AVAILABLE_TO_BUDGET &&
        one.transactionAmt > 0 &&
        DateTime.fromISO(
          DateTime.isDateTime(one.transactionDate)
            ? one.transactionDate.toISODate()
            : one.transactionDate,
        ).hasSame(DateTime.now(), "month"),
    )
    .reduce((sum, one) => sum + one.transactionAmt, 0);

const toCents = (amount) => Math.round(amount * 100) / 100;

/**
 * @param {object[]} transfers - what Got Paid would make
 * @param {object[]} balances - every envelope's name and balance
 */
export function fillPlan(transfers, balances) {
  const byID = new Map(balances.map((one) => [one.categoryID, one]));
  const total = toCents(
    transfers.reduce((sum, transfer) => sum + transfer.catTranAmt, 0),
  );
  return {
    envelopes: transfers.map((transfer) => ({
      categoryID: transfer.toCategoryID,
      name: byID.get(transfer.toCategoryID)?.categoryName,
      amount: transfer.catTranAmt,
    })),
    total,
    after: toCents((byID.get(AVAILABLE_TO_BUDGET)?.Balance ?? 0) - total),
  };
}
