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
  DateTime.fromISO(iso).toLocaleString({ month: "short", day: "numeric" });

const LABEL_WIDTH = 96;
const LABEL_HEIGHT = 44;

/**
 * A box in the page's colour with a thin border (it reads over any series
 * colour, light or dark) and two centred lines, its top centre at (x, y)
 */
function BrushLabel({ x, y, date, value }) {
  const theme = useTheme();
  return (
    <g>
      <rect
        x={x - LABEL_WIDTH / 2}
        y={y}
        width={LABEL_WIDTH}
        height={LABEL_HEIGHT}
        rx={6}
        fill={theme.palette.background.paper}
        stroke={theme.palette.divider}
      />
      <text
        x={x}
        y={y + 17}
        textAnchor="middle"
        fontSize={12}
        fill={theme.palette.text.secondary}
      >
        {date}
      </text>
      <text
        x={x}
        y={y + 35}
        textAnchor="middle"
        fontSize={14}
        fontWeight="bold"
        fill={theme.palette.text.primary}
      >
        {value}
      </text>
    </g>
  );
}

/**
 * While the chart is being dragged across (MUI's brush): a dashed line at
 * each end of the span with its date and total, and the change between them
 * at the bottom, like MUI's brush demo.
 */
function BrushChange({ accounts, history }) {
  const brush = useBrush();
  const xScale = useXScale();
  const { left, top, width, height } = useDrawingArea();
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

  // The ends sit on the points the change is between; a label stays inside
  // the plot, and the second drops below the first when they'd overlap
  const xOf = (iso) => xScale(new Date(`${iso}T00:00:00`));
  const inside = (x, boxWidth) =>
    Math.min(Math.max(x, left + boxWidth / 2), left + width - boxWidth / 2);
  const fromX = xOf(span.from);
  const toX = xOf(span.to);
  const fromLabelX = inside(fromX, LABEL_WIDTH);
  const toLabelX = inside(toX, LABEL_WIDTH);
  const overlap = toLabelX - fromLabelX < LABEL_WIDTH + 4;
  const ends = [
    {
      iso: span.from,
      value: span.start,
      x: fromX,
      labelX: fromLabelX,
      y: top + 8,
    },
    {
      iso: span.to,
      value: span.end,
      x: toX,
      labelX: toLabelX,
      y: top + 8 + (overlap ? LABEL_HEIGHT + 6 : 0),
    },
  ];
  // The change in the app's money colours (as the figures above the chart)
  const changeColour =
    span.change < 0 ? theme.palette.error.light : theme.palette.success.light;

  const changeText = `${formatSignedCad(span.change)}${
    span.percent == null ? "" : ` (${formatPercent(span.percent)})`
  }`;
  // About 8px a character at 14px bold, plus padding
  const changeWidth = changeText.length * 8 + 24;
  const changeX = inside((fromX + toX) / 2, changeWidth);
  const changeY = top + height - 40;

  return (
    <g pointerEvents="none">
      {ends.map((end) => (
        <g key={end.iso}>
          <line
            x1={end.x}
            x2={end.x}
            y1={top}
            y2={top + height}
            stroke={theme.palette.text.primary}
            strokeOpacity={0.7}
            strokeWidth={1.5}
            strokeDasharray="4 4"
          />
          <BrushLabel
            x={end.labelX}
            y={end.y}
            date={shortDate(end.iso)}
            value={currencyFormatterNoCents.format(end.value)}
          />
        </g>
      ))}
      <rect
        x={changeX - changeWidth / 2}
        y={changeY}
        width={changeWidth}
        height={30}
        rx={15}
        fill={theme.palette.background.paper}
        stroke={changeColour}
        strokeWidth={1.5}
      />
      <text
        x={changeX}
        y={changeY + 20}
        textAnchor="middle"
        fontSize={14}
        fontWeight="bold"
        fill={changeColour}
      >
        {changeText}
      </text>
    </g>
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
