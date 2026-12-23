// "You got paid" after a paycheque is added: Got Paid, offered at the
// moment it is needed. Give the new transactions to `offerFill` once they are
// saved and render `fillDialog`.
import { use, useState } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import { fetchWrapper } from "../../utils/api";
import { leftText } from "../../utils/common";
import FillEnvelopesDialog from "./FillEnvelopesDialog";
import { autoCatTrans, previewAutoCatTrans } from "./gotPaid";
import { fillPlan, isLikePay, moneyInNow, usualPay } from "./payday";

export default function useFillEnvelopes() {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // What the dialog asks about; null = closed
  const [offer, setOffer] = useState(null);

  /**
   * Asks once for these new transactions, when a paycheque is among them.
   * `importMessage` is for the ones from a file: the import's own snackbar,
   * shown again after "Not now".
   */
  const offerFill = async (transactions, importMessage = null) => {
    const moneyIn = moneyInNow(transactions);
    if (moneyIn.length === 0) return;
    try {
      const [all, accounts, transfers, balances] = await Promise.all([
        fetchWrapper({ url: "transaction" }),
        fetchWrapper({ url: "account" }),
        previewAutoCatTrans(),
        fetchWrapper({ url: "category/balance" }),
      ]);
      const usual = usualPay(all, accounts);
      const pay = moneyIn.filter((one) => isLikePay(one.transactionAmt, usual));
      const received = pay.reduce((sum, one) => sum + one.transactionAmt, 0);
      // Nothing to ask when every envelope has its budget
      if (pay.length === 0 || transfers.length === 0) return;
      // The page's message would lie over the dialog, which says more
      setSnackbar(null);
      setOffer({
        pay,
        received,
        importMessage,
        ...fillPlan(transfers, balances),
      });
    } catch (error) {
      // The paycheque is saved; Got Paid is still on Envelope Transfer
      setSnackbar({ children: error.message, severity: "error" });
    }
  };

  const fill = async () => {
    const made = await autoCatTrans();
    push({
      resource: "categoryTransfer",
      kind: "create",
      data: {
        entries: made.map((row) => ({ id: row.catTranID, index: AT_END, row })),
      },
    });
    const envelopes = made.length === 1 ? "envelope" : "envelopes";
    setSnackbar({
      children: `${made.length} ${envelopes} filled. Available to Budget has ${leftText(offer.after)}.`,
      severity: "success",
    });
    revalidator.revalidate();
    // Closes here: the dialog's own close is "Not now"
    setOffer(null);
    return false;
  };

  const notNow = () => {
    setOffer(null);
    if (offer.importMessage) setSnackbar(offer.importMessage);
  };

  const fillDialog = offer && (
    <FillEnvelopesDialog
      {...offer}
      imported={Boolean(offer.importMessage)}
      onFill={fill}
      onClose={notNow}
    />
  );
  return { offerFill, fillDialog };
}
