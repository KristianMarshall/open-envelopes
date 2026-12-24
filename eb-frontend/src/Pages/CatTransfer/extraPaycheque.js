// The transfers that give a month's extra paycheque a job
import { DateTime } from "luxon";
import {
  deleteCatTransfers,
  saveCatTransferRow,
} from "../../Undo/resources/categoryTransfer";
import { AVAILABLE_TO_BUDGET } from "./payday";

/**
 * Moves the amounts (`{ categoryID, amount }`) from Available to Budget, all
 * or nothing, and returns the saved transfers. They are "Extra", so Got Paid
 * doesn't take them for the month's budget.
 */
export async function moveExtra(amounts) {
  const made = [];
  try {
    for (const { categoryID, amount } of amounts)
      made.push(
        await saveCatTransferRow({
          newRow: true,
          catTranDate: DateTime.now().toISODate(),
          catTranAmt: amount,
          fromCategoryID: AVAILABLE_TO_BUDGET,
          toCategoryID: categoryID,
          catTranMemo: "Extra paycheque",
          catTranExtra: true,
        }),
      );
  } catch (error) {
    if (made.length > 0) await deleteCatTransfers(made).catch(() => {}); // best effort
    throw error;
  }
  return made;
}
