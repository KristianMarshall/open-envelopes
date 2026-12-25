// A security's price chart, in its own currency: green when the price is up
// over the range and red when it's down, against a dashed line at the close
// the change counts from. The holding's average cost is a line too when it is
// near enough to show, and each buy and sale has a mark (TradeMarks.jsx).
// Dragging across it shows the change between two prices.
import { useTheme } from "@mui/material";
import {
  ChartsBrushOverlay,
  ChartsReferenceLine,
  LineChart,
  useBrush,
  useXScale,
} from "#mui-x/charts";
import { BrushSpan } from "./BrushChange";
import {
  pointLabel,
  priceChange,
  priceMarks,
  priceTicks,
} from "./priceChart";
import {
  formatOwnCurrency,
  formatPercent,
  formatSignedOwnCurrency,
} from "./portfolioFormat";
import TradeMarks from "./TradeMarks";

// Room above and below the line, as a part of what it spans
const PADDING = 0.08;

/** The change between the two prices the chart is dragged across */
function PriceBrush({ points, currency }) {
  const brush = useBrush();
  const xScale = useXScale();
  if (!brush) return null;
  const indexAt = (x) =>
    Math.min(Math.max(Math.round(xScale.invert(x)), 0), points.length - 1);
  const [from, to] = [brush.start.x, brush.current.x]
    .map(indexAt)
    .sort((a, b) => a - b);
  if (from === to) return null;
  const { change, percent } = priceChange(points[from], [points[to]]);
  const endAt = (index) => ({
    x: xScale(index),
    date: pointLabel(points[index]),
    value: formatOwnCurrency(points[index].close, currency),
  });
  return (
    <BrushSpan
      from={endAt(from)}
      to={endAt(to)}
      change={`${formatSignedOwnCurrency(change, currency)} (${formatPercent(percent)})`}
      isLoss={change < 0}
    />
  );
}

/**
 * `base` and `points` are the price history's (`usePriceHistory`), `avgCost`
 * the holding's average cost a share (null once sold), `activities` the
 * page's activities in view and `accountName(id)` an account's name
 */
export default function PriceChart({
  base,
  points,
  currency,
  avgCost,
  securityID,
  activities,
  accountName,
  height,
}) {
  const theme = useTheme();
  const isUp = priceChange(base, points).change >= 0;
  const closes = [base.close, ...points.map((point) => point.close)];
  const low = Math.min(...closes);
  const high = Math.max(...closes);
  // A price that never moved still gets some room
  const padding = (high - low) * PADDING || high * 0.01;
  const min = low - padding;
  const max = high + padding;
  const ticks = priceTicks(points);
  const price = (value) => formatOwnCurrency(value, currency);

  return (
    <LineChart
      height={height}
      margin={{ left: 0, right: 8, top: 8, bottom: 0 }}
      hideLegend
      xAxis={[
        {
          data: points.map((_, index) => index),
          scaleType: "linear",
          domainLimit: "strict",
          tickInterval: [...ticks.keys()],
          valueFormatter: (index, { location }) =>
            location === "tick"
              ? (ticks.get(index) ?? "")
              : pointLabel(points[index]),
        },
      ]}
      yAxis={[{ min, max, width: 72, tickNumber: 5, valueFormatter: price }]}
      series={[
        {
          id: "price",
          data: points.map((point) => point.close),
          label: "Price",
          color: isUp ? theme.palette.success.main : theme.palette.error.main,
          area: true,
          baseline: "min",
          showMark: false,
          curve: "linear",
          valueFormatter: price,
        },
      ]}
      sx={{ "& .MuiLineChart-area": { fillOpacity: 0.12 } }}
      brushConfig={{ enabled: true }}
    >
      <ChartsReferenceLine
        y={base.close}
        lineStyle={{ strokeDasharray: "2 4", strokeOpacity: 0.6 }}
      />
      {avgCost > min && avgCost < max && (
        <ChartsReferenceLine
          y={avgCost}
          label="Your average cost"
          labelAlign="start"
          labelStyle={{ fontSize: 12 }}
          lineStyle={{ strokeDasharray: "6 4" }}
        />
      )}
      <TradeMarks
        marks={priceMarks(activities, securityID, points)}
        accountName={accountName}
        currency={currency}
      />
      <ChartsBrushOverlay />
      <PriceBrush points={points} currency={currency} />
    </LineChart>
  );
}
