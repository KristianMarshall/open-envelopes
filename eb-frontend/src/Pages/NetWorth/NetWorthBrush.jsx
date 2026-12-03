// While the Net Worth chart is being dragged across (MUI's brush): a dashed
// line at each end of the span with its month and net worth, and the change
// between them at the bottom, like the Portfolio's chart. Render it inside
// ChartsSurface, after ChartsBrushOverlay.
import { useTheme } from "@mui/material";
import { useBrush, useDrawingArea, useXScale } from "#mui-x/charts";
import { formatMoneyNoCents } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatSignedCad } from "../Portfolio/portfolioFormat";
import { monthIndexAt, spanChange } from "./netWorthSpan";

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

/** `months` are the chart's rows, `{ date, net }` (see `spanChange`) */
export default function NetWorthBrush({ months }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const brush = useBrush();
  const xScale = useXScale("months");
  const { left, top, width, height } = useDrawingArea();
  const theme = useTheme();
  if (!brush) return null;
  const [rangeStart, rangeEnd] = xScale.range();
  const indexAt = (x) => monthIndexAt(x, rangeStart, rangeEnd, months.length);
  const span = spanChange(
    months,
    indexAt(brush.start.x),
    indexAt(brush.current.x),
  );
  if (!span) return null;

  // The ends sit in the middle of their month's band; a label stays inside
  // the plot, and the second drops below the first when they'd overlap
  const xOf = (index) =>
    rangeStart + ((index + 0.5) * (rangeEnd - rangeStart)) / months.length;
  const inside = (x, boxWidth) =>
    Math.min(Math.max(x, left + boxWidth / 2), left + width - boxWidth / 2);
  const fromX = xOf(span.fromIndex);
  const toX = xOf(span.toIndex);
  const fromLabelX = inside(fromX, LABEL_WIDTH);
  const toLabelX = inside(toX, LABEL_WIDTH);
  const overlap = toLabelX - fromLabelX < LABEL_WIDTH + 4;
  const ends = [
    {
      key: "from",
      date: span.from,
      value: span.start,
      x: fromX,
      labelX: fromLabelX,
      y: top + 8,
    },
    {
      key: "to",
      date: span.to,
      value: span.end,
      x: toX,
      labelX: toLabelX,
      y: top + 8 + (overlap ? LABEL_HEIGHT + 6 : 0),
    },
  ];
  // The change in the app's money colours (as the figures above the chart)
  const changeColour =
    span.change < 0 ? theme.palette.error.light : theme.palette.success.light;
  const changeText = formatSignedCad(span.change);
  // About 8px a character at 14px bold, plus padding
  const changeWidth = changeText.length * 8 + 24;
  const changeX = inside((fromX + toX) / 2, changeWidth);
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
          <BrushLabel
            x={end.labelX}
            y={end.y}
            date={end.date}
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
