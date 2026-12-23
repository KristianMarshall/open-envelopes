// "Fill your envelopes?" after a paycheque is added: Got Paid, offered at the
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
import { fillPlan, receivedNow } from "./payday";

export default function useFillEnvelopes() {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // What the dialog asks about; null = closed
  const [offer, setOffer] = useState(null);

  const offerFill = async (transactions) => {
    const received = receivedNow(transactions);
    if (received === 0) return;
    try {
      const [transfers, balances] = await Promise.all([
        previewAutoCatTrans(),
        fetchWrapper({ url: "category/balance" }),
      ]);
      // Nothing to ask when every envelope has its budget
      if (transfers.length === 0) return;
      // "Saved." would lie over the dialog, which says more
      setSnackbar(null);
      setOffer({ received, ...fillPlan(transfers, balances) });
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
  };

  const fillDialog = offer && (
    <FillEnvelopesDialog
      {...offer}
      onFill={fill}
      onClose={() => setOffer(null)}
    />
  );
  return { offerFill, fillDialog };
}
