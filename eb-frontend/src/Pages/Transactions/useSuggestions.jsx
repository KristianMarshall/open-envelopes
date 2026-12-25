// The suggested transactions of the Transactions page: which there are, and
// adding one or saying no to it (docs/features/suggested-transactions.md).
import { use, useCallback, useRef, useState } from "react";
import { Button } from "@mui/material";
import { DateTime } from "luxon";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { StateContext } from "../../Context";
import { fetchWrapper } from "../../utils/api";
import { shortDate } from "../../utils/common";
import {
  areSuggestionsIntroduced,
  saveSuggestionsIntroduced,
} from "./suggestionIntro";
import { suggestTransactions, suggestionRow } from "./suggestions";
import { transactionCardText } from "./transactionCardText";
import { savedText } from "./transactionForm";

const refusal = (method, body) =>
  fetchWrapper({ method, url: "suggestion/refusal", body });

/** `lookups` is the page's loader data */
export default function useSuggestions(lookups) {
  const revalidator = useRevalidator();
  const { setSnackbar } = use(StateContext);
  const { categoryBalances } = useRouteLoaderData("sidebar");
  const [isIntroducing, setIsIntroducing] = useState(
    () => !areSuggestionsIntroduced(),
  );
  // One answer at a time: a second tap on ✓ would add it twice
  const isBusyRef = useRef(false);

  // The suggested rows for the table's (useTopRows.js)
  const suggest = useCallback(
    (transactions) =>
      suggestTransactions(transactions, {
        ...lookups,
        ...lookups.suggestionSettings,
        now: DateTime.now(),
      }).map(suggestionRow),
    [lookups],
  );

  const finishIntro = () => {
    saveSuggestionsIntroduced();
    setIsIntroducing(false);
  };

  const answer = async (action) => {
    if (isBusyRef.current) return;
    isBusyRef.current = true;
    finishIntro();
    try {
      await action();
    } catch (error) {
      setSnackbar({ children: error.message, severity: "error" });
    } finally {
      isBusyRef.current = false;
    }
  };

  /** Adds a suggested row: `save(transaction)` saves and shows it */
  const accept = (row, save) =>
    answer(async () => {
      await save(row.suggestion.transaction);
      setSnackbar({
        children: savedText({
          envelope: lookups.categoryMap[row.categoryID].categoryName,
          balance: categoryBalances.find(
            (one) => one.categoryID === row.categoryID,
          )?.Balance,
          amount: row.transactionAmt,
        }),
        severity: "success",
      });
      revalidator.revalidate();
    });

  // Says what was refused, with a way back
  const showRefused = (text, takeBack, more) =>
    setSnackbar({
      children: text,
      severity: "success",
      action: (
        <>
          <Button
            color="inherit"
            size="small"
            onClick={() =>
              answer(async () => {
                setSnackbar(null);
                await takeBack();
                revalidator.revalidate();
              })
            }
          >
            Undo
          </Button>
          {more}
        </>
      ),
    });

  const refuse = (row) =>
    answer(async () => {
      const name = transactionCardText(row, lookups).title;
      const once = {
        suggestionKey: row.suggestion.key,
        suggestionDate: row.transactionDate,
      };
      const forGood = { ...once, suggestionDate: null };
      const takeBackOnce = () => refusal("DELETE", once);

      const never = async () => {
        await refusal("POST", { ...forGood, suggestionName: name });
        showRefused(`${name} won't be suggested again.`, async () => {
          await refusal("DELETE", forGood);
          await takeBackOnce();
        });
        revalidator.revalidate();
      };

      await refusal("POST", { ...once, suggestionName: name });
      showRefused(
        `Left out ${name} on ${shortDate(row.transactionDate)}.`,
        takeBackOnce,
        <Button color="inherit" size="small" onClick={() => answer(never)}>
          Never suggest this
        </Button>,
      );
      revalidator.revalidate();
    });

  return { suggest, isIntroducing, finishIntro, accept, refuse };
}
