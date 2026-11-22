// The Portfolio grids' list view cards (phones), the activity type chip
// both the grid and the cards show, and the grid's "edited" amount cell. A card reads the account and security
// names from the page's loader data.
import { Box, Chip, IconButton, Tooltip, Typography } from "@mui/material";
import { PriceChange } from "@mui/icons-material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { ACTIVITY_TYPES, tradeAmount } from "./activityFields";
import {
  currencyFormatter,
  getCurrencyColour,
  shortDate,
} from "../../utils/common";
import {
  formatCad,
  formatOwnCurrency,
  formatPercent,
  formatShares,
  formatSignedCad,
} from "./portfolioFormat";

export function ActivityTypeChip({ type }) {
  const { label, color } = ACTIVITY_TYPES[type];
  return <Chip label={label} color={color} size="small" variant="outlined" />;
}

/**
 * The activity grid's cell for a trade's amount typed over the worked-out
 * one: "edited" beside it and, in its tooltip, what the trade works out to.
 */
export function EditedAmount({ row, formattedValue }) {
  const workedOut = tradeAmount(row, row.activityConversionRate ?? 1);
  return (
    <Tooltip
      title={`Typed to match the broker. The trade works out to ${formatSignedCad(workedOut)}; clear the amount to use that.`}
    >
      <span>
        {formattedValue}
        <Typography
          component="span"
          variant="caption"
          sx={{ ml: 0.5, color: "text.secondary" }}
        >
          edited
        </Typography>
      </span>
    </Tooltip>
  );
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
  if (row.isCash)
    return (
      <CardLayout
        title={`Cash · ${accountName}`}
        amount={formatCad(row.value)}
        details={
          row.pendingCash
            ? `${currencyFormatter.format(row.pendingCash)} pending`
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
            onClick={() => onSetPrice(row.securityID)}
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
  return (
    <CardLayout
      title={security ? `${type} ${security.securitySymbol}` : type}
      amount={formatSignedCad(row.activityAmount)}
      amountColour={getCurrencyColour(row.activityAmount)}
      details={`${shortDate(row.activityDate)} · ${accountName}${trade}`}
    />
  );
}
