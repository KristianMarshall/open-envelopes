// The figures at the top of the Portfolio page. A figure that isn't known
// (null: a price or a CAD amount is missing) is a dash.
import { Box, Typography } from "@mui/material";
import { getCurrencyColour } from "../../utils/common";
import { formatCad, formatPercent, formatSignedCad } from "./portfolioFormat";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/**
 * A figure with its label. `signed` figures are changes (with a sign and a
 * colour), and `percent` is the change as a fraction. `text` shows instead
 * of a CAD amount (shares, a price in USD, a date).
 */
export function Stat({ label, value, signed, percent, text }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const known = value != null;
  return (
    <Box role="group" aria-label={label} sx={{ minWidth: 0 }}>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        variant="h6"
        component="p"
        sx={{
          fontWeight: "bold",
          fontSize: { xs: "1rem", sm: "1.25rem" },
          whiteSpace: "nowrap",
          color: signed && known ? getCurrencyColour(value) : undefined,
        }}
      >
        {text ?? (signed ? formatSignedCad(value) : formatCad(value))}
      </Typography>
      {percent != null && (
        <Typography
          variant="caption"
          sx={{ color: getCurrencyColour(value), whiteSpace: "nowrap" }}
        >
          {formatPercent(percent)}
        </Typography>
      )}
    </Box>
  );
}

/**
 * `totals` are `{ value, today, totalGain, realizedThisYear,
 * dividendsThisYear }`; the realized gain is the sales' gains this year
 * (part of the total gain)
 */
export default function PortfolioStats({ totals }) {
  const { value, today } = totals;
  const todayPercent =
    value != null && today != null && value !== today
      ? today / (value - today)
      : null;
  return (
    <>
      <Stat label="Total value" value={value} />
      <Stat label="Today" value={today} signed percent={todayPercent} />
      <Stat label="Total gain" value={totals.totalGain} signed />
      <Stat
        label="Realized this year"
        value={totals.realizedThisYear}
        signed
      />
      <Stat label="Dividends this year" value={totals.dividendsThisYear} />
    </>
  );
}
