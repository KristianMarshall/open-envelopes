// The Portfolio page's charts: value over time (stacked, or a line per
// series: by account, or by holding) and the allocation donut (by holding,
// plus cash), and the time range buttons. Dragging across a value chart
// shows the change over that span (MUI's brush; `BrushChange`, which the
// holding view's chart uses too). A holding's slice, legend item or name
// opens its view.
import { DateTime } from "luxon";
import {
  Box,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
  useTheme,
} from "@mui/material";
import {
  ChartsBrushOverlay,
  LineChart,
  PieChart,
  useBrush,
  useDrawingArea,
  useXScale,
} from "#mui-x/charts";
import {
  formatMoney,
  formatMoneyNoCents,
  moneyAxisFormatter,
} from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { CASH_COLOUR, RANGES, holdingColour } from "./chartOptions";
import HoldingLink from "./HoldingLink";
import { spanChange } from "./portfolioData";
import { formatPercent, formatSignedCad } from "./portfolioFormat";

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

/** The value charts' time range: 6M, 1Y or All (`RANGES`) */
export function RangeButtons({ range, onChange }) {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={range}
      onChange={(_event, value) => value && onChange(value)}
      aria-label="Time range"
    >
      {RANGES.map((option) => (
        <ToggleButton key={option.value} value={option.value}>
          {option.value}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}

/**
 * While the chart is being dragged across (MUI's brush): a dashed line at
 * each end of the span with its date and total (the sum of the history's
 * `keys`), and the change between them at the bottom, like MUI's brush demo.
 */
export function BrushChange({ keys, history }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const brush = useBrush();
  const xScale = useXScale();
  const { left, top, width, height } = useDrawingArea();
  const theme = useTheme();
  if (!brush) return null;
  const isoAt = (x) => DateTime.fromJSDate(xScale.invert(x)).toISODate();
  const span = spanChange(
    history,
    keys,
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
            value={formatMoneyNoCents(end.value)}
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
 * Values over time, one point a day: stacked areas (the total), or a line
 * per series when not `stacked`. `series` are `{ key, label, colour,
 * securityID }`, `key` a field of the `history` points (`{ date, <key>:
 * value or null }`); a day with no value (incomplete) is left out of the
 * series' area. Clicking a series with a `securityID` in the legend calls
 * `onOpenHolding(securityID)`.
 */
export function ValueChart({
  series,
  history,
  height,
  stacked,
  onOpenHolding,
}) {
  // Privacy mode hides the axis's labels and the tooltips' amounts
  const amountsHidden = usePrivacyMode();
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
      yAxis={[{ valueFormatter: moneyAxisFormatter(amountsHidden), width: 56 }]}
      series={series.map((item) => ({
        id: item.key,
        dataKey: item.key,
        label: item.label,
        color: item.colour,
        area: stacked,
        stack: stacked ? "total" : undefined,
        showMark: false,
        curve: "monotoneX",
        valueFormatter: (value) =>
          value == null ? "Incomplete" : formatMoney(value),
      }))}
      hideLegend={series.length < 2}
      slotProps={{
        legend: {
          direction: "horizontal",
          // Only holdings open something (the items are then buttons)
          ...(series.some((item) => item.securityID != null) && {
            onItemClick: (_event, item) => {
              const securityID = series.find(
                (entry) => entry.key === item.seriesId,
              )?.securityID;
              if (securityID != null) onOpenHolding(securityID);
            },
          }),
        },
      }}
      brushConfig={{ enabled: true }}
    >
      <ChartsBrushOverlay />
      <BrushChange keys={series.map((item) => item.key)} history={history} />
    </LineChart>
  );
}

/**
 * What the money is in: the donut with its total in the middle and a list
 * beside it. `slices` are `{ id, label, value, securityID }` (see
 * `allocationSlices`); a holding's slice calls `onOpenHolding(securityID)`
 * and its name in the list is a link to its view.
 * Cash below zero has no slice, so without a cash slice the middle says
 * "Invested" rather than "Total": it is the holdings alone, which can differ
 * from the Total value above.
 */
export function AllocationChart({ slices, size, onOpenHolding }) {
  // Re-renders when privacy mode flips: the total and the tooltips' amounts
  usePrivacyMode();
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  const hasCash = slices.some((slice) => slice.id === "cash");
  const coloured = slices.map((slice, index) => ({
    ...slice,
    color:
      slice.id === "cash"
        ? CASH_COLOUR
        : holdingColour(index),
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
          sx={{ "& .MuiPieChart-arc": { cursor: "pointer" } }}
          onItemClick={(_event, { dataIndex }) => {
            const { securityID } = coloured[dataIndex];
            if (securityID != null) onOpenHolding(securityID);
          }}
          series={[
            {
              data: coloured,
              innerRadius: "62%",
              paddingAngle: 1.5,
              cornerRadius: 3,
              highlightScope: { fade: "global", highlight: "item" },
              valueFormatter: (item) =>
                `${formatMoney(item.value)} (${percent(item.value)})`,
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
            {formatMoneyNoCents(total)}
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
              {slice.securityID == null ? (
                slice.label
              ) : (
                <HoldingLink securityID={slice.securityID}>
                  {slice.label}
                </HoldingLink>
              )}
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
