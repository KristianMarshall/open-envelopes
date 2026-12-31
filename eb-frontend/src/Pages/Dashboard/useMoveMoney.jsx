// Moving money into an envelope from a page that isn't Envelope Transfer (the
// Dashboard's "Cover" and "Move money", the bill calendar's "Cover"): call
// `moveMoney(row)` and render `moveMoneyDialog`.
import { use, useState } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import { fetchWrapper } from "../../utils/api";
import { formatMoney, leftText } from "../../utils/common";
import TransferEditDialog from "../CatTransfer/TransferEditDialog";
import { moveMoneyDefaults } from "./moveMoney";

const AVAILABLE_TO_BUDGET = 1;

/**
 * @param {{ categoryID: number, Envelope: string, Balance: number }[]}
 *   envelopes - all of them, Available to Budget too
 */
export default function useMoveMoney(envelopes) {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // What the dialog starts with; undefined = closed
  const [initial, setInitial] = useState();
  const find = (id) => envelopes.find((one) => one.categoryID === id);

  /** `row` is the envelope; a balance below zero is the amount asked for */
  const moveMoney = (row) =>
    setInitial(
      moveMoneyDefaults(row, find(AVAILABLE_TO_BUDGET)?.Balance ?? 0),
    );

  async function saveTransfer(row) {
    const response = await fetchWrapper({
      method: "POST",
      url: "envelope-transfer",
      body: {
        catTranDate: row.catTranDate.toISODate(),
        catTranAmt: row.catTranAmt,
        fromCategoryID: row.fromCategoryID,
        toCategoryID: row.toCategoryID,
        catTranMemo: row.catTranMemo,
        catTranExtra: row.catTranExtra,
      },
    });
    const saved = { ...row, catTranID: response.insertId };
    // No transfer grid is open here: the revalidation after an undo is what
    // refreshes the balances
    push({
      resource: "categoryTransfer",
      kind: "create",
      data: { entries: [{ id: saved.catTranID, index: AT_END, row: saved }] },
    });
    // The envelope as it will be: its balance here is from before the move
    const to = find(row.toCategoryID);
    const balance = Math.round((to.Balance + row.catTranAmt) * 100) / 100;
    setSnackbar({
      children: `Moved ${formatMoney(row.catTranAmt)}. ${to.Envelope} ${balance < 0 ? "is" : "has"} ${leftText(balance)}.`,
      severity: "success",
    });
    return saved;
  }

  const moveMoneyDialog = initial !== undefined && (
    <TransferEditDialog
      row={null}
      title="Move money"
      initial={initial}
      saveRow={saveTransfer}
      onChange={() => revalidator.revalidate()}
      onClose={() => setInitial(undefined)}
    />
  );
  return { moveMoney, moveMoneyDialog };
}
