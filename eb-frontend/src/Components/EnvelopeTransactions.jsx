import { useEffect, useState } from "react";
import { Alert, Box, Button, Skeleton, Typography } from "@mui/material";
import { fetchWrapper } from "../utils/api";
import { formatMoney, getCurrencyColour, shortDate } from "../utils/common";
import { usePrivacyMode } from "../Privacy/privacyMode";
import { transactionsOfMonth } from "../Pages/Dashboard/envelopeMonth";

// A year of groceries is a long list: the rest is a press away
const FIRST_SHOWN = 50;

/**
 * An envelope's transactions in the month `endDate` is in, or in the last few
 * `months` up to it, newest first; only those of `vendorID` if it is given (0:
 * those without a vendor). `when` is that time in words, for an empty
 * list. The list is read again when `envelope` is another object (new data
 * from the page's loader: a save, undo).
 */
export default function EnvelopeTransactions({
  envelope,
  vendorID,
  endDate,
  months = 1,
  when,
}) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  // null while loading
  const [transactions, setTransactions] = useState(null);
  const [failure, setFailure] = useState(null);
  const [showsAll, setShowsAll] = useState(false);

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
          transactionsOfMonth(all, envelope.categoryID, endDate, months)
            .filter(
              (one) => vendorID === undefined || (one.vendorID ?? 0) === vendorID,
            )
            .map((one) => ({ ...one, vendorName: names.get(one.vendorID) })),
        );
        setFailure(null);
      })
      .catch((error) => isCurrent && setFailure(error.message));
    return () => {
      isCurrent = false;
    };
  }, [envelope, vendorID, endDate, months]);

  if (failure) return <Alert severity="error">{failure}</Alert>;
  if (transactions === null) return <Skeleton height={56} />;
  if (transactions.length === 0)
    return (
      <Typography sx={{ textAlign: "center", color: "text.secondary" }}>
        No transactions {when}
      </Typography>
    );
  const shown = showsAll ? transactions : transactions.slice(0, FIRST_SHOWN);
  return (
    <>
      <Box
        component="ul"
        aria-label="Transactions"
        sx={{ listStyle: "none", m: 0, p: 0 }}
      >
        {shown.map((one) => (
          <EnvelopeTransaction key={one.transactionID} transaction={one} />
        ))}
      </Box>
      {shown.length < transactions.length && (
        <Button
          fullWidth
          onClick={() => setShowsAll(true)}
          sx={{ textTransform: "none" }}
        >
          Show all {transactions.length}
        </Button>
      )}
    </>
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
