// The Portfolio grids' list view cards (phones), and the activity type chip
// both the grid and the cards show.
import { Box, Chip, Typography } from "@mui/material";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import {
  currencyFormatter,
  getCurrencyColour,
  shortDate,
} from "../../utils/common";
import {
  formatOwnCurrency,
  formatPercent,
  formatShares,
} from "./portfolioFormat";
import { mockAccounts } from "./mockPortfolio";

const ACTIVITY_TYPES = {
  buy: { label: "Buy", color: "primary" },
  sell: { label: "Sell", color: "warning" },
  deposit: { label: "Deposit", color: "success" },
  withdrawal: { label: "Withdrawal", color: "default" },
  dividend: { label: "Dividend", color: "info" },
};

export function ActivityTypeChip({ type }) {
  const { label, color } = ACTIVITY_TYPES[type];
  return <Chip label={label} color={color} size="small" variant="outlined" />;
}

const accountName = (accountID) =>
  mockAccounts.find((account) => account.portfolioAccountID === accountID)
    ?.portfolioAccountName;

function CardLayout({ title, amount, amountColour, details, aside }) {
  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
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
          sx={{ fontWeight: "bold", flexShrink: 0, color: amountColour }}
        >
          {amount}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
          {details}
        </Typography>
        {aside}
      </Box>
    </Box>
  );
}

/** A holding: symbol and value, then shares × price and the gain */
export function HoldingCard({ row }) {
  if (row.isCash)
    return (
      <CardLayout
        title={`Cash · ${accountName(row.portfolioAccountID)}`}
        amount={currencyFormatter.format(row.value)}
        details="Not invested"
      />
    );
  return (
    <CardLayout
      title={`${row.symbol} · ${accountName(row.portfolioAccountID)}`}
      amount={currencyFormatter.format(row.value)}
      details={`${formatShares(row.shares)} × ${formatOwnCurrency(row.price, row.currency)}`}
      aside={
        <Typography
          variant="body2"
          sx={{ flexShrink: 0, color: getCurrencyColour(row.gain) }}
        >
          {formatPercent(row.gainPct)}
        </Typography>
      }
    />
  );
}

/** An activity: type and symbol with the amount, then date and account */
export function ActivityCard({ row }) {
  const what = row.symbol
    ? `${ACTIVITY_TYPES[row.type].label} ${row.symbol}`
    : ACTIVITY_TYPES[row.type].label;
  const trade = row.shares
    ? ` · ${formatShares(row.shares)} @ ${formatOwnCurrency(row.price, row.currency)}`
    : "";
  return (
    <CardLayout
      title={what}
      amount={currencyFormatter.format(row.amount)}
      amountColour={getCurrencyColour(row.amount)}
      details={`${shortDate(row.date)} · ${accountName(row.portfolioAccountID)}${trade}`}
    />
  );
}
