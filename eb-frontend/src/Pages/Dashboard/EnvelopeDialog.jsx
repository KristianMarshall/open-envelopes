import { useEffect, useId, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogContent,
  IconButton,
  Skeleton,
  Typography,
  useMediaQuery,
} from "@mui/material";
import { Close } from "@mui/icons-material";
import { useLoaderData } from "react-router";
import { fetchWrapper } from "../../utils/api";
import {
  formatMoney,
  getCurrencyColour,
  leftText,
  shortDate,
} from "../../utils/common";
import useBackCloses from "../../Hooks/useBackCloses";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import AddTransactionButton from "../Transactions/AddTransactionButton";
import WhatsLeftBar from "./WhatsLeftBar";
import { envelopeCardText, monthInWords } from "./envelopeCardText";
import { fundedText, transactionsOfMonth } from "./envelopeMonth";

/**
 * One envelope for the Dashboard's month: what is left, what was spent from it,
 * and the everyday things to do with it. Renaming it and changing its budget
 * are behind Edit.
 *
 * `row` is the Dashboard row; when it changes (a save, undo) the list is read
 * again. `onEdit` and `onMoveMoney` open their own dialogs over this one.
 */
export default function EnvelopeDialog({ row, onEdit, onMoveMoney, onClose }) {
  const titleId = useId();
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  useBackCloses(onClose);
  const isPhone = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  const { endDate } = useLoaderData();
  const when = monthInWords(endDate);
  // null while loading
  const [transactions, setTransactions] = useState(null);
  const [failure, setFailure] = useState(null);

  useEffect(() => {
    let isCurrent = true;
    Promise.all([
      fetchWrapper({ url: "transaction" }),
      fetchWrapper({ url: "vendor" }),
    ])
      .then(([all, vendors]) => {
        if (!isCurrent) return;
        const names = new Map(
          vendors.map((vendor) => [vendor.vendorID, vendor.vendorName]),
        );
        setTransactions(
          transactionsOfMonth(all, row.categoryID, endDate).map((one) => ({
            ...one,
            vendorName: names.get(one.vendorID),
          })),
        );
        setFailure(null);
      })
      .catch((error) => isCurrent && setFailure(error.message));
    return () => {
      isCurrent = false;
    };
  }, [row, endDate]);

  const funded = fundedText(row);
  return (
    <Dialog
      open
      fullScreen={isPhone}
      fullWidth
      maxWidth="xs"
      onClose={onClose}
      aria-labelledby={titleId}
    >
      <Box sx={{ display: "flex", alignItems: "center", p: 1, gap: 1 }}>
        <IconButton aria-label="Close" onClick={onClose}>
          <Close />
        </IconButton>
        <Typography
          id={titleId}
          component="h2"
          noWrap
          sx={{
            flex: 1,
            minWidth: 0,
            textAlign: "center",
            fontSize: "1.25rem",
            fontWeight: 500,
          }}
        >
          {row.Envelope}
        </Typography>
        <Button onClick={onEdit} sx={{ textTransform: "none" }}>
          Edit
        </Button>
      </Box>
      <DialogContent sx={{ pt: 1 }}>
        <Typography
          sx={{
            textAlign: "center",
            fontSize: "2rem",
            fontWeight: "bold",
            color: getCurrencyColour(row.Balance),
          }}
        >
          {leftText(row.Balance || 0)}
        </Typography>
        <WhatsLeftBar row={row} sx={{ height: 8, borderRadius: 4, my: 1 }} />
        <Typography
          variant="body2"
          sx={{ textAlign: "center", color: "text.secondary" }}
        >
          {envelopeCardText(row, when).details}
          {funded && (
            <>
              <br />
              {funded}
            </>
          )}
        </Typography>
        <Box sx={{ display: "flex", gap: 1, my: 2 }}>
          <Button
            variant="outlined"
            onClick={onMoveMoney}
            sx={{ flex: 1, textTransform: "none" }}
          >
            Move money
          </Button>
          <AddTransactionButton
            label="Add purchase"
            initialCategoryID={row.categoryID}
            sx={{ flex: 1, textTransform: "none" }}
          />
        </Box>
        {failure && <Alert severity="error">{failure}</Alert>}
        {!failure && transactions === null && <Skeleton height={56} />}
        {transactions?.length === 0 && (
          <Typography sx={{ textAlign: "center", color: "text.secondary" }}>
            No transactions {when}
          </Typography>
        )}
        {transactions?.length > 0 && (
          <Box
            component="ul"
            aria-label="Transactions"
            sx={{ listStyle: "none", m: 0, p: 0 }}
          >
            {transactions.map((one) => (
              <EnvelopeTransaction key={one.transactionID} transaction={one} />
            ))}
          </Box>
        )}
      </DialogContent>
    </Dialog>
  );
}

// The vendor and the amount, then the date and the memo
function EnvelopeTransaction({ transaction }) {
  const { vendorName, transactionMemo, transactionAmt } = transaction;
  const details = [
    shortDate(transaction.transactionDate),
    vendorName && transactionMemo,
    transaction.transactionPending === 1 && "Pending",
  ];
  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        justifyContent: "space-between",
        gap: 1,
        py: 1,
        borderTop: 1,
        borderColor: "divider",
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography noWrap>
          {vendorName || transactionMemo || "No vendor"}
        </Typography>
        <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
          {details.filter(Boolean).join(" · ")}
        </Typography>
      </Box>
      <Typography
        sx={{ flexShrink: 0, color: getCurrencyColour(transactionAmt) }}
      >
        {formatMoney(transactionAmt)}
      </Typography>
    </Box>
  );
}
