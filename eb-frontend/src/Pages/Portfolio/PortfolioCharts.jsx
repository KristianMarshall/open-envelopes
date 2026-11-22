// The Portfolio page's charts: value over time (stacked by account, or a
// line per account) and the allocation donut (by holding, plus cash).
// Dragging across the value chart shows the change over that span (MUI's
// brush).
import { DateTime } from "luxon";
import { Box, Stack, Typography, useTheme } from "@mui/material";
import {
  ChartsBrushOverlay,
  LineChart,
  PieChart,
  useBrush,
  useDrawingArea,
  useXScale,
} from "#mui-x/charts";
import {
  compactCurrencyFormatter,
  currencyFormatter,
  currencyFormatterNoCents,
} from "../../utils/common";
import { spanChange } from "./portfolioData";
import { formatPercent, formatSignedCad } from "./portfolioFormat";

const ACCOUNT_COLOURS = ["#4292c6", "#41ab5d", "#ef8a3c", "#9e6ad3"];
const SLICE_COLOURS = [
  "#4292c6",
  "#41ab5d",
  "#ef8a3c",
  "#9e6ad3",
  "#e05d8a",
  "#d4b13f",
  "#5bc0be",
];
const CASH_COLOUR = "#8c8c8c";

const monthLabel = (date) =>
  date.toLocaleDateString(undefined, { month: "short", year: "2-digit" });

const shortDate = (iso) =>
  DateTime.fromISO(iso).toLocaleString(DateTime.DATE_MED);

/**
 * While the chart is being dragged across: the change in the total over the
 * span, written above it ("Oct 3, 2022 – Dec 20, 2022: +$1,234.00 (+5.2%)").
 */
function BrushChange({ accounts, history }) {
  const brush = useBrush();
  const xScale = useXScale();
  const { left, top, width } = useDrawingArea();
  const theme = useTheme();
  if (!brush) return null;
  const isoAt = (x) => DateTime.fromJSDate(xScale.invert(x)).toISODate();
  const span = spanChange(
    history,
    accounts,
    isoAt(brush.start.x),
    isoAt(brush.current.x),
  );
  if (!span) return null;
  const text = `${shortDate(span.from)} – ${shortDate(span.to)}: ${formatSignedCad(span.change)}${
    span.percent == null ? "" : ` (${formatPercent(span.percent)})`
  }`;
  // Centred over the span, kept inside the plot
  const middle = (brush.start.x + brush.current.x) / 2;
  const x = Math.min(Math.max(middle, left + 150), left + width - 150);
  return (
    <text
      x={x}
      y={top + 16}
      textAnchor="middle"
      fontSize={13}
      fontWeight="bold"
      fill={
        span.change < 0 ? theme.palette.error.main : theme.palette.success.main
      }
      stroke={theme.palette.background.paper}
      strokeWidth={4}
      paintOrder="stroke"
    >
      {text}
    </text>
  );
}

/**
 * The accounts' values, one point a day: stacked areas (the total), or a
 * line per account when not `stacked`. `history` is the API's:
 * `{ date, account<ID>: value or null }`; a day with no value (incomplete)
 * is left out of the account's area.
 */
export function ValueChart({ accounts, history, height, stacked }) {
  const dataset = history.map((point) => ({
    ...point,
    date: new Date(`${point.date}T00:00:00`),
  }));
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
      yAxis={[{ valueFormatter: compactCurrencyFormatter, width: 56 }]}
      series={accounts.map((account) => ({
        dataKey: `account${account.portfolioAccountID}`,
        label: account.portfolioAccountName,
        color:
          ACCOUNT_COLOURS[account.portfolioAccountID % ACCOUNT_COLOURS.length],
        area: stacked,
        stack: stacked ? "total" : undefined,
        showMark: false,
        curve: "monotoneX",
        valueFormatter: (value) =>
          value == null ? "Incomplete" : currencyFormatter.format(value),
      }))}
      hideLegend={accounts.length < 2}
      slotProps={{ legend: { direction: "horizontal" } }}
      brushConfig={{ enabled: true }}
    >
      <ChartsBrushOverlay />
      <BrushChange accounts={accounts} history={history} />
    </LineChart>
  );
}

/**
 * What the money is in: the donut with its total in the middle and a list
 * beside it. `slices` are `{ id, label, value }` (see `allocationSlices`).
 * Cash below zero has no slice, so without a cash slice the middle says
 * "Invested" rather than "Total": it is the holdings alone, which can differ
 * from the Total value above.
 */
export function AllocationChart({ slices, size }) {
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const hasCash = slices.some((slice) => slice.id === "cash");
  const coloured = slices.map((slice, index) => ({
    ...slice,
    color:
      slice.id === "cash"
        ? CASH_COLOUR
        : SLICE_COLOURS[index % SLICE_COLOURS.length],
  }));
  const percent = (value) => `${((value / total) * 100).toFixed(1)}%`;

  return (
    <Stack
      direction="row"
      sx={{ alignItems: "center", gap: 2, flexWrap: "wrap" }}
    >
      <Box sx={{ position: "relative", width: size, height: size }}>
        <PieChart
          width={size}
          height={size}
          hideLegend
          margin={0}
          series={[
            {
              data: coloured,
              innerRadius: "62%",
              paddingAngle: 1.5,
              cornerRadius: 3,
              highlightScope: { fade: "global", highlight: "item" },
              valueFormatter: (item) =>
                `${currencyFormatter.format(item.value)} (${percent(item.value)})`,
            },
          ]}
        />
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            {hasCash ? "Total" : "Invested"}
          </Typography>
          <Typography sx={{ fontWeight: "bold" }}>
            {currencyFormatterNoCents.format(total)}
          </Typography>
        </Box>
      </Box>
      <Box
        component="ul"
        sx={{
          listStyle: "none",
          m: 0,
          p: 0,
          minWidth: 150,
          maxWidth: 260,
          flex: 1,
        }}
      >
        {coloured.map((slice) => (
          <Box
            component="li"
            key={slice.id}
            sx={{ display: "flex", alignItems: "center", gap: 1, py: 0.25 }}
          >
            <Box
              sx={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                bgcolor: slice.color,
                flexShrink: 0,
              }}
            />
            <Typography variant="body2" sx={{ flex: 1 }}>
              {slice.label}
            </Typography>
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              {percent(slice.value)}
            </Typography>
          </Box>
        ))}
      </Box>
    </Stack>
  );
}
