// What a new paycheque asks: "You got paid" (Got Paid, offered at the moment it
// is needed), then once whether it came on the regular payday; and for a
// month's third one, with the envelopes full already, what to do with it. Give
// the new transactions to `offerFill` once they are saved and render
// `fillDialog`.
import { use, useState } from "react";
import { useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { afterDialogCloses } from "../../Hooks/useBackCloses";
import { AT_END } from "../../Undo/undoResources";
import { push } from "../../Undo/undoStack";
import { apiCallUpdateCategory } from "../../Undo/resources/category";
import { fetchWrapper } from "../../utils/api";
import { leftText } from "../../utils/common";
import ExtraPaychequeDialog from "./ExtraPaychequeDialog";
import FillEnvelopesDialog from "./FillEnvelopesDialog";
import PaydayDialog from "./PaydayDialog";
import { moveExtra } from "./extraPaycheque";
import { autoCatTrans, previewAutoCatTrans } from "./gotPaid";
import {
  AVAILABLE_TO_BUDGET,
  extraPlan,
  fillPlan,
  isLikePay,
  moneyInNow,
  paydayQuestion,
  usualPay,
} from "./payday";

const counted = (count) => `${count} ${count === 1 ? "envelope" : "envelopes"}`;

export default function useFillEnvelopes() {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  // The open dialog ("fill", "extra" or "payday") and what the dialogs show;
  // null = closed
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
      const [all, accounts, transfers, balances, categories, timeOptions] =
        await Promise.all([
          fetchWrapper({ url: "transaction" }),
          fetchWrapper({ url: "account" }),
          previewAutoCatTrans(),
          fetchWrapper({ url: "category/balance" }),
          fetchWrapper({ url: "category" }),
          fetchWrapper({ url: "settings/timeOptions" }),
        ]);
      const usual = usualPay(all, accounts);
      const paycheques = moneyIn.filter((one) =>
        isLikePay(one.transactionAmt, usual),
      );
      if (paycheques.length === 0) return;
      const payday = paydayQuestion(paycheques, categories, timeOptions);
      const extra = extraPlan(paycheques, categories, timeOptions, balances);
      let dialog;
      if (transfers.length > 0) dialog = "fill";
      else if (extra) dialog = "extra";
      else if (payday) dialog = "payday";
      // Nothing to ask: every envelope has its budget
      else return;
      // The page's message would lie over the dialog, which says more
      setSnackbar(null);
      setOffer({
        dialog,
        paycheques,
        importMessage,
        fill: fillPlan(transfers, balances),
        extra,
        payday,
      });
    } catch (error) {
      // The paycheque is saved; Got Paid is still on Envelope Transfer
      setSnackbar({ children: error.message, severity: "error" });
    }
  };

  // Closes the dialog; `message` is the snackbar to show, after the question
  // about the payday when that is still to come
  const finish = (message) => {
    setOffer(null);
    if (offer.payday && offer.dialog !== "payday")
      afterDialogCloses(() =>
        setOffer({ ...offer, dialog: "payday", importMessage: message }),
      );
    else if (message) setSnackbar(message);
  };
  const notNow = () => finish(offer.importMessage);

  // The transfers a dialog made, as one undo step
  const recordMade = (made) => {
    push({
      resource: "categoryTransfer",
      kind: "create",
      data: {
        entries: made.map((row) => ({ id: row.catTranID, index: AT_END, row })),
      },
    });
    revalidator.revalidate();
  };

  // The next three close through `finish` themselves, so they return false:
  // a dialog's own close is "Not now"
  const fill = async () => {
    const made = await autoCatTrans();
    recordMade(made);
    finish({
      children: `${counted(made.length)} filled. Available to Budget has ${leftText(offer.fill.after)}.`,
      severity: "success",
    });
    return false;
  };

  const move = async (amounts) => {
    const made = await moveExtra(amounts);
    recordMade(made);
    const moved = made.reduce((sum, row) => sum + row.catTranAmt, 0);
    finish({
      children: `Moved to ${counted(made.length)}. Available to Budget has ${leftText(offer.extra.available - moved)}.`,
      severity: "success",
    });
    return false;
  };

  const keepTrack = async (payBonus) => {
    const { payDate, payBonus: before } = offer.payday.pay;
    const to = { payDate, payBonus };
    await apiCallUpdateCategory({ categoryID: AVAILABLE_TO_BUDGET, ...to });
    push({
      resource: "category",
      kind: "payChange",
      data: {
        pay: { from: { payDate: null, payBonus: Boolean(before) }, to },
        entries: [],
      },
    });
    revalidator.revalidate();
    finish(
      offer.importMessage ?? {
        children: "Your paydays are on Budget Config.",
        severity: "success",
      },
    );
    return false;
  };

  const dontAskAgain = () =>
    apiCallUpdateCategory({
      categoryID: AVAILABLE_TO_BUDGET,
      payDateAsked: true,
    }).catch(() => {}); // it is asked again then

  const received = offer?.paycheques.reduce(
    (sum, one) => sum + one.transactionAmt,
    0,
  );
  const dialogs = {
    fill: () => (
      <FillEnvelopesDialog
        {...offer.fill}
        pay={offer.paycheques}
        received={received}
        imported={Boolean(offer.importMessage)}
        onFill={fill}
        onClose={notNow}
      />
    ),
    extra: () => (
      <ExtraPaychequeDialog
        {...offer.extra}
        received={received}
        onMove={move}
        onClose={notNow}
      />
    ),
    payday: () => (
      <PaydayDialog
        {...offer.payday}
        onKeep={keepTrack}
        onChangePay={dontAskAgain}
        onClose={() => {
          dontAskAgain();
          notNow();
        }}
      />
    ),
  };
  return { offerFill, fillDialog: offer && dialogs[offer.dialog]() };
}
