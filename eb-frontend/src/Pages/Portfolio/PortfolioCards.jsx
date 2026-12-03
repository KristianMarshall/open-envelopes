// The Portfolio grids' list view cards (phones), the activity type chip
// both the grid and the cards show, the activity grid's USD/CAD cell and the
// grids' Shares cell. A card reads the account and security names from the
// page's loader data.
import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import { PriceChange } from "@mui/icons-material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { ACTIVITY_TYPES, isSplit, splitRatioText } from "./activityFields";
import { BUDGET_ROW_TOOLTIP, isBudgetRow } from "./budgetRows";
import {
  formatMoney,
  getCurrencyColour,
  shortDate,
} from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import {
  HIDDEN_SHARES,
  formatCad,
  formatOwnCurrency,
  formatPercent,
  formatRateDifference,
  formatShares,
  formatSignedCad,
} from "./portfolioFormat";

export function ActivityTypeChip({ type }) {
  const { label, color } = ACTIVITY_TYPES[type];
  return <Chip label={label} color={color} size="small" variant="outlined" />;
}

/** Marks a Deposit or Withdrawal that comes from the funding envelope */
export function BudgetChip() {
  return (
    <Tooltip title={BUDGET_ROW_TOOLTIP}>
      <Chip label="Budget" size="small" />
    </Tooltip>
  );
}

/**
 * The activity grid's USD/CAD cell: the rate a USD trade used and, when it
 * differs from the day's close (`activityMarketRate`), how far ("+1.5%"),
 * with both rates in its tooltip.
 */
export function RateCell({ row, formattedValue }) {
  const rate = row.activityConversionRate;
  const close = row.activityMarketRate;
  const difference = formatRateDifference(rate, close);
  if (!difference) return formattedValue;
  return (
    <Tooltip
      title={`Rate used ${rate.toFixed(4)}; the day's close ${close.toFixed(4)}`}
    >
      <span>
        {formattedValue}
        <Typography
          component="span"
          variant="caption"
          sx={{ ml: 0.5, color: "text.secondary" }}
        >
          {difference}
        </Typography>
      </span>
    </Tooltip>
  );
}

/**
 * A grid cell for a number of shares: `MoneyCell`'s rule (the valueFormatter
 * stays real, the cell hides it in privacy mode), with the hidden text for
 * shares, which aren't dollars
 */
export function SharesCell({ value, formattedValue }) {
  const hidden = usePrivacyMode();
  if (hidden && typeof value === "number" && formattedValue) return HIDDEN_SHARES;
  return formattedValue ?? null;
}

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

const useAccountName = (accountID) =>
  useLoaderData().accounts.find(
    (account) => account.portfolioAccountID === accountID,
  )?.portfolioAccountName;

/**
 * A holding: symbol and value, then shares × price and the gain, with a
 * button for `onSetPrice(securityID)` on a security
 */
export function HoldingCard({ row, onSetPrice }) {
  const accountName = useAccountName(row.portfolioAccountID);
  // Re-renders the memoized card when privacy mode flips
  usePrivacyMode();
  if (row.isCash)
    return (
      <CardLayout
        title={`Cash · ${accountName}`}
        amount={formatCad(row.value)}
        details={
          row.pendingCash
            ? `${formatMoney(row.pendingCash)} pending`
            : "Not invested"
        }
      />
    );
  return (
    <CardLayout
      title={`${row.symbol} · ${accountName}`}
      amount={formatCad(row.value)}
      details={`${formatShares(row.shares)} × ${formatOwnCurrency(row.price, row.currency)}`}
      aside={
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Typography
            variant="body2"
            sx={{ flexShrink: 0, color: getCurrencyColour(row.gain) }}
          >
            {formatPercent(row.gainPct)}
          </Typography>
          <IconButton
            size="small"
            aria-label={`Set a closing price for ${row.symbol}`}
            onClick={(event) => {
              // The card itself opens the holding
              event.stopPropagation();
              onSetPrice(row.securityID);
            }}
            sx={{ my: -0.5 }}
          >
            <PriceChange fontSize="small" />
          </IconButton>
        </Box>
      }
    />
  );
}

/** An activity: type and symbol with the CAD amount, then date and account */
export function ActivityCard({ row }) {
  const { accounts, securities } = useLoaderData();
  // Re-renders the memoized card when privacy mode flips
  usePrivacyMode();
  const accountName = accounts.find(
    (account) => account.portfolioAccountID === row.portfolioAccountID,
  )?.portfolioAccountName;
  const security = securities.find(
    (item) => item.securityID === row.securityID,
  );
  const type = ACTIVITY_TYPES[row.activityType].label;
  const price = formatOwnCurrency(row.activityPrice, security?.securityCurrency);
  const trade = row.activityQuantity
    ? ` · ${formatShares(row.activityQuantity)} @ ${price}`
    : "";
  // A split shows its ratio, and has no amount
  const split = isSplit(row.activityType) ? ` · ${splitRatioText(row)}` : "";
  return (
    <CardLayout
      title={security ? `${type} ${security.securitySymbol}` : type}
      amount={split ? "" : formatSignedCad(row.activityAmount)}
      amountColour={getCurrencyColour(row.activityAmount)}
      details={`${shortDate(row.activityDate)} · ${accountName}${trade}${split}`}
      aside={isBudgetRow(row) ? <BudgetChip /> : undefined}
    />
  );
}
