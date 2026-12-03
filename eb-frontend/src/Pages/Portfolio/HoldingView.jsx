// The Portfolio page's view of one holding (`?holding=<securityID>`): its
// title with a way back to all holdings, its figures, and its chart of value
// and what was invested over the page's time range. The page puts the
// activity grid, filtered to the security, below it.
import { Link as RouterLink, useSearchParams } from "react-router";
import { Alert, Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { ArrowBack } from "@mui/icons-material";
import { DateTime } from "luxon";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { inRange } from "./chartOptions";
import HoldingChart from "./HoldingChart";
import { holdingPoints } from "./holdingChart";
import { RangeButtons } from "./PortfolioCharts";
import { holdingSearch } from "./portfolioData";
import { formatOwnCurrency, formatShares } from "./portfolioFormat";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { Stat } from "./PortfolioStats";

const longDate = (iso) =>
  iso ? DateTime.fromISO(iso).toLocaleString(DateTime.DATE_MED) : "—";

/** The back arrow to all holdings, then the symbol and name */
export function HoldingTitle({ symbol, name }) {
  const [params] = useSearchParams();
  return (
    <Stack direction="row" sx={{ alignItems: "center", gap: 1, minWidth: 0 }}>
      <Tooltip title="All holdings">
        <IconButton
          component={RouterLink}
          nativeButton={false}
          to={holdingSearch(params, null)}
          aria-label="All holdings"
        >
          <ArrowBack />
        </IconButton>
      </Tooltip>
      <Typography variant="h5" component="h2" sx={{ fontWeight: "bold" }}>
        {symbol}
      </Typography>
      <Typography noWrap sx={{ color: "text.secondary", minWidth: 0 }}>
        {name}
      </Typography>
    </Stack>
  );
}

/** The holding's figures (`holdingSummary`), in the page's figure grid */
export function HoldingStats({ summary }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const own = (value) => formatOwnCurrency(value, summary.currency);
  const returns = (
    <>
      <Stat label="Realized gain" value={summary.realized} signed />
      <Stat label="Dividends" value={summary.dividends} />
      <Stat label="Total return" value={summary.totalReturn} signed />
    </>
  );
  if (summary.isSold)
    return (
      <>
        {returns}
        <Stat label="Sold" text={longDate(summary.soldOn)} />
      </>
    );
  return (
    <>
      <Stat label="Value" value={summary.value} />
      <Stat
        label="Today"
        value={summary.today}
        signed
        percent={summary.todayPct}
      />
      <Stat
        label="Gain"
        value={summary.gain}
        signed
        percent={summary.gainPct}
      />
      <Stat label="Shares" text={formatShares(summary.shares)} />
      <Stat label="Price" text={own(summary.price)} />
      <Stat label="Average cost" text={own(summary.avgCost)} />
      {returns}
      <Stat label="Held since" text={longDate(summary.since)} />
    </>
  );
}

/**
 * The chart's heading with the time range buttons, then the chart, once the
 * holdings' history (`useHoldingHistory`) has arrived
 */
export function HoldingChartSection({
  summary,
  history,
  error,
  range,
  onRangeChange,
  date,
  activities,
  accountName,
}) {
  const isSmall = usePageMediaQuery("down", "sm");
  const points = history
    ? inRange(holdingPoints(history, summary.securityID), range, date)
    : [];
  let body;
  if (error)
    body = (
      <Alert severity="error">
        The holding's history couldn't be loaded: {error.message}
      </Alert>
    );
  else if (!history) body = <Box sx={{ height: isSmall ? 220 : 300 }} />;
  else if (points.length < 2)
    body = (
      <Typography variant="body2" sx={{ color: "text.secondary", mt: 2 }}>
        Not held in this range.
      </Typography>
    );
  else
    body = (
      <HoldingChart
        points={points}
        securityID={summary.securityID}
        activities={activities}
        accountName={accountName}
        currency={summary.currency}
        height={isSmall ? 220 : 300}
      />
    );
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: "bold", mr: "auto" }}>
          Value and invested
        </Typography>
        <RangeButtons range={range} onChange={onRangeChange} />
      </Stack>
      {body}
    </Box>
  );
}
