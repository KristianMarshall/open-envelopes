// The Portfolio page's charts: value over time (stacked, or a line per
// series: by account, or by holding) and the allocation donut (by holding,
// plus cash), and the time range buttons. Dragging across a value chart
// shows the change over that span (MUI's brush; `BrushChange.jsx`). A holding's slice, legend item or name
// opens its view.
import {
  Box,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { ChartsBrushOverlay, LineChart, PieChart } from "#mui-x/charts";
import {
  formatMoney,
  formatMoneyNoCents,
  moneyAxisFormatter,
} from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import BrushChange from "./BrushChange";
import { CASH_COLOUR, dateLabels, holdingColour } from "./chartOptions";
import HoldingLink from "./HoldingLink";

/** A chart's time range: one of `ranges` (`VALUE_RANGES`, `PRICE_RANGES`) */
export function RangeButtons({ ranges, range, onChange }) {
  return (
    <ToggleButtonGroup
      size="small"
      exclusive
      value={range}
      onChange={(_event, value) => value && onChange(value)}
      aria-label="Time range"
    >
      {ranges.map((option) => (
        <ToggleButton key={option} value={option} sx={{ px: 1 }}>
          {option}
        </ToggleButton>
      ))}
    </ToggleButtonGroup>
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
          valueFormatter: dateLabels(history),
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
