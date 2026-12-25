// What a chart shows while it is being dragged across (MUI's brush): a dashed
// line at each end of the span with its date and value, and the change between
// them at the bottom, like MUI's brush demo. `BrushSpan` draws it;
// `BrushChange` works it out for a chart of daily CAD values (the value chart,
// a holding's value), and PriceChart.jsx for a security's price.
import { DateTime } from "luxon";
import { useTheme } from "@mui/material";
import { useBrush, useDrawingArea, useXScale } from "#mui-x/charts";
import { formatMoneyNoCents } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { spanChange } from "./portfolioData";
import { formatPercent, formatSignedCad } from "./portfolioFormat";

const shortDate = (iso) =>
  DateTime.fromISO(iso).toLocaleString({ month: "short", day: "numeric" });

// Wide enough for a price's date and time ("Dec 22, 11:30 a.m.")
const LABEL_WIDTH = 120;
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
 * `from` and `to` are the span's ends, `{ x, date, value }` with the date and
 * value as text; `change` is the text between them and `isLoss` its colour
 */
export function BrushSpan({ from, to, change, isLoss }) {
  const { left, top, width, height } = useDrawingArea();
  const theme = useTheme();
  // A label stays inside the plot, and the second drops below the first when
  // they'd overlap
  const inside = (x, boxWidth) =>
    Math.min(Math.max(x, left + boxWidth / 2), left + width - boxWidth / 2);
  const fromLabelX = inside(from.x, LABEL_WIDTH);
  const toLabelX = inside(to.x, LABEL_WIDTH);
  const overlap = toLabelX - fromLabelX < LABEL_WIDTH + 4;
  const ends = [
    { ...from, key: "from", labelX: fromLabelX, y: top + 8 },
    {
      ...to,
      key: "to",
      labelX: toLabelX,
      y: top + 8 + (overlap ? LABEL_HEIGHT + 6 : 0),
    },
  ];
  // The change in the app's money colours (as the figures above the chart)
  const changeColour = isLoss
    ? theme.palette.error.light
    : theme.palette.success.light;
  // About 8px a character at 14px bold, plus padding
  const changeWidth = change.length * 8 + 24;
  const changeX = inside((from.x + to.x) / 2, changeWidth);
  const changeY = top + height - 40;

  return (
    <g pointerEvents="none">
      {ends.map((end) => (
        <g key={end.key}>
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
          <BrushLabel x={end.labelX} y={end.y} date={end.date} value={end.value} />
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
        {change}
      </text>
    </g>
  );
}

/** The change in the sum of the `history` points' `keys`, over the dragged span */
export default function BrushChange({ keys, history }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const brush = useBrush();
  const xScale = useXScale();
  if (!brush) return null;
  const isoAt = (x) => DateTime.fromJSDate(xScale.invert(x)).toISODate();
  const span = spanChange(
    history,
    keys,
    isoAt(brush.start.x),
    isoAt(brush.current.x),
  );
  if (!span) return null;

  // The ends sit on the points the change is between
  const endAt = (iso, value) => ({
    x: xScale(new Date(`${iso}T00:00:00`)),
    date: shortDate(iso),
    value: formatMoneyNoCents(value),
  });
  return (
    <BrushSpan
      from={endAt(span.from, span.start)}
      to={endAt(span.to, span.end)}
      change={`${formatSignedCad(span.change)}${
        span.percent == null ? "" : ` (${formatPercent(span.percent)})`
      }`}
      isLoss={span.change < 0}
    />
  );
}
