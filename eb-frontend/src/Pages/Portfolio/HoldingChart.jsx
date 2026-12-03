// The holding view's chart: the holding's value and what was invested in it
// (its CAD cost) over time, green between the lines while it is up and red
// while it is down, with a mark on each buy (up) and sale (down) whose
// tooltip says what was traded. Dragging across it shows the change in value
// over the span (`BrushChange`, as on the page's value chart).
import { DateTime } from "luxon";
import { Tooltip, useTheme } from "@mui/material";
import {
  ChartsBrushOverlay,
  LineChart,
  useXScale,
  useYScale,
} from "#mui-x/charts";
import { formatMoney, moneyAxisFormatter } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { gainBands, tradeMarks } from "./holdingChart";
import { BrushChange } from "./PortfolioCharts";
import { formatOwnCurrency, formatShares } from "./portfolioFormat";

const VALUE_COLOUR = "#4292c6";
const INVESTED_COLOUR = "#8c8c8c";
const MARK_SIZE = 7;

const toDate = (iso) => new Date(`${iso}T00:00:00`);

const monthLabel = (date) =>
  date.toLocaleDateString(undefined, { month: "short", year: "2-digit" });

const money = (value) =>
  value == null ? "Incomplete" : formatMoney(value);

/** The areas between the lines: green above what was invested, red below */
function GainArea({ points }) {
  const xScale = useXScale();
  const yScale = useYScale();
  const theme = useTheme();
  const bands = gainBands(
    points.map((point) => ({ ...point, x: toDate(point.date).getTime() })),
  );
  return (
    <g pointerEvents="none">
      {bands.map((band) => (
        <path
          key={`${band.points[0].x}`}
          d={`M${band.points
            .map(({ x, y }) => `${xScale(new Date(x))},${yScale(y)}`)
            .join("L")}Z`}
          fill={
            band.positive
              ? theme.palette.success.main
              : theme.palette.error.main
          }
          fillOpacity={0.15}
        />
      ))}
    </g>
  );
}

/** What a mark's tooltip says: "Bought 10 at $30.12 · TFSA · Dec 1, 2022" */
function markText(mark, accountName, currency) {
  const verb = mark.activityType === "buy" ? "Bought" : "Sold";
  const price = formatOwnCurrency(mark.activityPrice, currency);
  const date = DateTime.fromISO(mark.activityDate).toLocaleString(
    DateTime.DATE_MED,
  );
  return `${verb} ${formatShares(mark.activityQuantity)} at ${price} · ${accountName} · ${date}`;
}

/** A triangle per buy (pointing up) and sale (pointing down) */
function TradeMarks({ marks, accountName, currency }) {
  const xScale = useXScale();
  const yScale = useYScale();
  const theme = useTheme();
  return (
    <g>
      {marks.map((mark) => {
        const x = xScale(toDate(mark.activityDate));
        const y = yScale(mark.y);
        const isBuy = mark.activityType === "buy";
        const tip = isBuy ? y - MARK_SIZE : y + MARK_SIZE;
        const base = isBuy ? y + MARK_SIZE : y - MARK_SIZE;
        return (
          <Tooltip
            key={mark.activityID}
            title={markText(mark, accountName(mark.portfolioAccountID), currency)}
          >
            <path
              d={`M${x},${tip}L${x + MARK_SIZE},${base}L${x - MARK_SIZE},${base}Z`}
              fill={
                isBuy ? theme.palette.success.main : theme.palette.error.main
              }
              stroke={theme.palette.background.paper}
              strokeWidth={1.5}
            />
          </Tooltip>
        );
      })}
    </g>
  );
}

/**
 * `points` are `holdingPoints`' (`{ date, value, cost }`, already cut to the
 * time range), `activities` the page's activities in view, `accountName(id)`
 * an account's name and `currency` the security's
 */
export default function HoldingChart({
  points,
  securityID,
  activities,
  accountName,
  currency,
  height,
}) {
  // Privacy mode hides the axis's labels, the tooltips' amounts and the
  // marks' share counts
  const amountsHidden = usePrivacyMode();
  const dataset = points.map((point) => ({
    ...point,
    date: toDate(point.date),
  }));
  const marks = tradeMarks(activities, securityID, points);
  return (
    <LineChart
      height={height}
      dataset={dataset}
      margin={{ left: 0, right: 8, top: 8, bottom: 0 }}
      xAxis={[
        {
          dataKey: "date",
          scaleType: "time",
          valueFormatter: monthLabel,
          tickNumber: 6,
        },
      ]}
      yAxis={[{ valueFormatter: moneyAxisFormatter(amountsHidden), width: 56 }]}
      series={[
        {
          id: "value",
          dataKey: "value",
          label: "Value",
          color: VALUE_COLOUR,
          showMark: false,
          // Straight between days, as the shaded bands are
          curve: "linear",
          valueFormatter: money,
        },
        {
          id: "invested",
          dataKey: "cost",
          label: "Invested",
          color: INVESTED_COLOUR,
          showMark: false,
          curve: "linear",
          valueFormatter: money,
        },
      ]}
      slotProps={{ legend: { direction: "horizontal" } }}
      sx={{
        '& .MuiLineChart-line[data-series="invested"]': {
          strokeDasharray: "6 4",
        },
      }}
      brushConfig={{ enabled: true }}
    >
      <GainArea points={points} />
      <TradeMarks marks={marks} accountName={accountName} currency={currency} />
      <ChartsBrushOverlay />
      <BrushChange keys={["value"]} history={points} />
    </LineChart>
  );
}
