// The Portfolio page's view of one holding (`?holding=<securityID>`): its
// title with a way back to all holdings, its figures, and its chart: the
// security's price, down to every five minutes of the day, or the holding's
// value and what was invested in it. The page puts the
// activity grid, filtered to the security, below it.
import { Link as RouterLink, useSearchParams } from "react-router";
import {
  Alert,
  Box,
  IconButton,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import { ArrowBack } from "@mui/icons-material";
import { DateTime } from "luxon";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import useSavedSetting from "../../SavedLayouts/useSavedSetting";
import { getCurrencyColour, shortDate } from "../../utils/common";
import {
  DEFAULT_PRICE_RANGE,
  PRICE_RANGES,
  VALUE_RANGES,
  inRange,
  rangePhrase,
  rangeStart,
} from "./chartOptions";
import HoldingChart from "./HoldingChart";
import { holdingPoints } from "./holdingChart";
import { RangeButtons } from "./PortfolioCharts";
import { holdingSearch } from "./portfolioData";
import {
  formatOwnCurrency,
  formatPercent,
  formatShares,
  formatSignedOwnCurrency,
} from "./portfolioFormat";
import PeriodRow from "./PeriodRow";
import PriceChart from "./PriceChart";
import { priceChange } from "./priceChart";
import usePriceHistory from "./usePriceHistory";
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
 * What a price's change is over: "today" (or "on Dec 24", when the market
 * hasn't opened since), "in the past month" ("from Nov 4 to Dec 4" for an
 * earlier one), or "since Dec 21, 2024" for a security whose prices start
 * later than the range
 */
function changePeriod({ base, points }, range, end, today) {
  const newest = points.at(-1).date;
  if (range === "1D")
    return newest === today ? "today" : `on ${shortDate(newest)}`;
  const start = rangeStart(range, end);
  const { days: late } = DateTime.fromISO(base.date).diff(
    DateTime.fromISO(start),
    "days",
  );
  // The server's day can be one ahead of the page's
  const isLate = late > 1;
  if (isLate && end === today) return `since ${longDate(base.date)}`;
  return rangePhrase(range, isLate ? base.date : start, end, today);
}

/** The price now and its change over the range: "$44.81 +$0.25 (+0.56%) today" */
function PriceSummary({ prices, range, end, today, currency }) {
  const { price, change, percent } = priceChange(prices.base, prices.points);
  return (
    <Typography
      variant="body2"
      role="group"
      aria-label="Change over the range"
      sx={{ color: "text.secondary" }}
    >
      <Box component="span" sx={{ fontWeight: "bold", color: "text.primary" }}>
        {formatOwnCurrency(price, currency)}
      </Box>{" "}
      <Box component="span" sx={{ color: getCurrencyColour(change) }}>
        {formatSignedOwnCurrency(change, currency)} ({formatPercent(percent)})
      </Box>{" "}
      {changePeriod(prices, range, end, today)}
    </Typography>
  );
}

const Note = ({ children }) => (
  <Typography variant="body2" sx={{ color: "text.secondary", mt: 2 }}>
    {children}
  </Typography>
);

/** The security's price over `range` up to `end`, from Yahoo as it is shown */
function PriceBody({
  summary,
  range,
  end,
  today,
  onEndChange,
  snapshot,
  height,
  ...chart
}) {
  const { prices, error } = usePriceHistory(
    summary.securityID,
    range,
    end === today ? null : end,
    snapshot,
  );
  const hasPrices = prices?.points.length > 1;
  let body;
  if (error)
    body = (
      <Alert severity="info" sx={{ mt: 1 }}>
        {error.message} The Value chart still works, from the saved prices.
      </Alert>
    );
  else if (!prices) body = <Box sx={{ height }} />;
  else if (!hasPrices)
    body = (
      <Note>
        {range === "1D"
          ? "Yahoo has no prices within this day (it keeps them for two years). Try a longer range."
          : "No prices in this range."}
      </Note>
    );
  else
    body = (
      <PriceChart
        base={prices.base}
        points={prices.points}
        currency={summary.currency}
        avgCost={summary.avgCost}
        securityID={summary.securityID}
        height={height}
        {...chart}
      />
    );
  return (
    <>
      <PeriodRow
        range={range}
        end={end}
        today={today}
        onEndChange={onEndChange}
        day={
          range === "1D" && hasPrices
            ? {
                shown: prices.points.at(-1).date,
                previous: prices.base.date,
                next: prices.next,
              }
            : undefined
        }
      >
        {hasPrices && (
          <PriceSummary
            prices={prices}
            range={range}
            end={end}
            today={today}
            currency={summary.currency}
          />
        )}
      </PeriodRow>
      {body}
    </>
  );
}

/** The holding's value and what was invested in it, once its history is here */
function ValueBody({
  summary,
  history,
  error,
  range,
  end,
  today,
  onEndChange,
  height,
  ...chart
}) {
  if (error)
    return (
      <Alert severity="error">
        The holding's history couldn't be loaded: {error.message}
      </Alert>
    );
  const held = history ? holdingPoints(history, summary.securityID) : [];
  const points = inRange(held, range, end);
  let body;
  if (!history) body = <Box sx={{ height }} />;
  else if (points.length < 2) body = <Note>Not held in this range.</Note>;
  else
    body = (
      <HoldingChart
        points={points}
        securityID={summary.securityID}
        currency={summary.currency}
        height={height}
        {...chart}
      />
    );
  return (
    <>
      <PeriodRow
        range={range}
        end={end}
        today={today}
        onEndChange={onEndChange}
        minDate={held[0]?.date}
      />
      {body}
    </>
  );
}

/**
 * The holding's chart, Price or Value (the choice and the price's time range
 * are remembered): its heading, the switch between them and the time range
 * buttons, the period shown (PeriodRow.jsx), then the chart. `range` is the
 * page's, for its value charts, `chartEnd` the day the charts end on (null
 * for `date`, today) and `history` the holdings' (`useHoldingHistory`).
 */
export function HoldingChartSection({
  summary,
  history,
  error,
  range,
  onRangeChange,
  chartEnd,
  onEndChange,
  date,
  snapshot,
  activities,
  accountName,
}) {
  const isSmall = usePageMediaQuery("down", "sm");
  const height = isSmall ? 220 : 300;
  const [showsPrice, setShowsPrice] = useSavedSetting(
    "portfolioChart",
    "holdingPrice",
    true,
  );
  const [savedPriceRange, setPriceRange] = useSavedSetting(
    "portfolioChart",
    "priceRange",
    DEFAULT_PRICE_RANGE,
  );
  // A range saved by another version may not be offered
  const priceRange = PRICE_RANGES.includes(savedPriceRange)
    ? savedPriceRange
    : DEFAULT_PRICE_RANGE;
  const shared = {
    summary,
    today: date,
    onEndChange,
    height,
    activities,
    accountName,
  };
  return (
    <Box sx={{ minWidth: 0 }}>
      <Stack
        direction="row"
        sx={{ alignItems: "center", flexWrap: "wrap", gap: 1, mb: 0.5 }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: "bold", mr: "auto" }}>
          {showsPrice ? "Price" : "Value and invested"}
        </Typography>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={showsPrice}
          onChange={(_event, value) => value !== null && setShowsPrice(value)}
          aria-label="Chart shows"
        >
          <ToggleButton value sx={{ px: 1 }}>
            Price
          </ToggleButton>
          <ToggleButton value={false} sx={{ px: 1 }}>
            Value
          </ToggleButton>
        </ToggleButtonGroup>
        {showsPrice ? (
          <RangeButtons
            ranges={PRICE_RANGES}
            range={priceRange}
            onChange={setPriceRange}
          />
        ) : (
          <RangeButtons
            ranges={VALUE_RANGES}
            range={range}
            onChange={onRangeChange}
          />
        )}
      </Stack>
      {showsPrice ? (
        <PriceBody
          range={priceRange}
          end={chartEnd ?? date}
          snapshot={snapshot}
          {...shared}
        />
      ) : (
        <ValueBody
          range={range}
          // All runs up to today, whatever period was shown before
          end={range === "All" ? date : (chartEnd ?? date)}
          history={history}
          error={error}
          {...shared}
        />
      )}
    </Box>
  );
}
