// Compact list-view cards for the Portfolio's holdings and activity grids.
import { Box, Chip, Typography } from "@mui/material";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { shortDate } from "../../utils/common";
import { formatCad, formatOwnCurrency, formatShares, formatSignedCad, signedCurrencyColour } from "./portfolioFormat";

const ACTIVITY_TYPES = {
  buy: { label: "Buy", color: "primary" },
  sell: { label: "Sell", color: "warning" },
  deposit: { label: "Deposit", color: "success" },
  withdrawal: { label: "Withdrawal", color: "default" },
  dividend: { label: "Dividend", color: "info" },
};

export function ActivityTypeChip({ type }) {
  const { label = type, color = "default" } = ACTIVITY_TYPES[type] ?? {};
  return <Chip label={label} color={color} size="small" variant="outlined" />;
}

function CardLayout({ title, amount, amountColour, details, aside }) {
  return (
    <Box sx={{ width: "100%", height: "100%", minWidth: 0, px: LIST_VIEW_CARD_PADDING, display: "flex", flexDirection: "column", justifyContent: "center", gap: 0.5 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>{title}</Typography>
        <Typography sx={{ fontWeight: "bold", flexShrink: 0, color: amountColour }}>{amount}</Typography>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>{details}</Typography>
        {aside}
      </Box>
    </Box>
  );
}

export function HoldingCard({ row }) {
  const account = row.accountName || "Account";
  return (
    <CardLayout
      title={`${row.symbol} · ${account}`}
      amount={formatCad(row.value)}
      details={row.isCash ? "Cash balance" : `${formatShares(row.shares)} × ${formatOwnCurrency(row.price, row.currency)}`}
      aside={!row.isCash && row.gain != null ? (
        <Typography variant="body2" sx={{ flexShrink: 0, color: signedCurrencyColour(row.gain) }}>
          {formatCad(row.gain)}
        </Typography>
      ) : undefined}
    />
  );
}

export function ActivityCard({ row }) {
  const type = ACTIVITY_TYPES[row.activityType]?.label ?? row.activityType;
  const trade = row.activityQuantity == null
    ? ""
    : ` · ${formatShares(row.activityQuantity)} @ ${formatOwnCurrency(row.activityPrice, row.securityCurrency)}`;
  return (
    <CardLayout
      title={row.securitySymbol ? `${type} ${row.securitySymbol}` : type}
      amount={formatSignedCad(row.activityAmount)}
      amountColour={signedCurrencyColour(row.activityAmount)}
      details={`${shortDate(row.activityDate)} · ${row.accountName || "Account"}${trade}`}
      aside={<ActivityTypeChip type={row.activityType} />}
    />
  );
}
