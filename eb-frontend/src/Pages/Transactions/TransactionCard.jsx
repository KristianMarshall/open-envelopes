import { Box, Chip, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { currencyFormatter, getCurrencyColour, shortDate } from "../../utils/common";

/**
 * A transaction in the grid's list view (phones): the vendor (else the memo)
 * and the amount, then the envelope, account and date. A pending one gets a
 * chip; the grid itself tints its row.
 */
export function TransactionCard({ row }) {
  const { categoryMap, accountMap, vendorMap } = useLoaderData();
  const title =
    vendorMap[row.vendorID]?.vendorName ||
    row.transactionMemo ||
    "No vendor or memo";
  const details = [
    categoryMap[row.categoryID]?.categoryName,
    accountMap[row.accountID]?.accountName,
    shortDate(row.transactionDate),
  ].filter(Boolean);

  return (
    <Box
      sx={{
        width: "100%",
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography
          sx={{
            fontWeight: "bold",
            flexShrink: 0,
            color: getCurrencyColour(row.transactionAmt),
          }}
        >
          {currencyFormatter.format(row.transactionAmt)}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography
          variant="body2"
          noWrap
          sx={{ color: "text.secondary", minWidth: 0, flexGrow: 1 }}
        >
          {details.join(" · ")}
        </Typography>
        {row.transactionPending === 1 && (
          <Chip label="Pending" size="small" color="warning" />
        )}
      </Box>
    </Box>
  );
}
