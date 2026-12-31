import { Box, Typography, useTheme } from "@mui/material";
import { DateTime } from "luxon";
import { BarChart, ChartsReferenceLine } from "#mui-x/charts";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import {
  formatMoney,
  formatMoneyNoCents,
  moneyAxisFormatter,
} from "../../utils/common";

/**
 * What was spent in each of the 12 `months`, a stacked bar each, by `series`
 * (`{ label, data, color }`), against the monthly `budget` if there is one (a
 * dashed line)
 */
export default function MonthlyChart({ months, series, budget = 0 }) {
  // Privacy mode hides the axis's labels and the tooltips' amounts
  const amountsHidden = usePrivacyMode();
  const theme = useTheme();
  const isSmall = usePageMediaQuery("down", "sm");
  const inWords = (month, location) =>
    DateTime.fromISO(month).toFormat(
      location === "tick" ? (isSmall ? "LLLLL" : "LLL") : "LLLL yyyy",
    );

  return (
    <>
      {budget > 0 && (
        <Typography
          variant="body2"
          sx={{ display: "flex", alignItems: "center", gap: 1 }}
        >
          <Box component="span" sx={{ width: 24, borderTop: "2px dashed" }} />
          Budget {formatMoneyNoCents(budget)} a month
        </Typography>
      )}
      <BarChart
        height={isSmall ? 260 : 340}
        margin={{ left: 0, right: 8, top: 16, bottom: 0 }}
        borderRadius={4}
        xAxis={[
          {
            data: months,
            scaleType: "band",
            valueFormatter: (month, { location }) => inWords(month, location),
            categoryGapRatio: 0.3,
            tickLabelInterval: () => true,
          },
        ]}
        yAxis={[
          {
            valueFormatter: moneyAxisFormatter(amountsHidden),
            width: 56,
            // The budget's line fits in even when less was spent every month
            domainLimit:
              budget > 0
                ? (min, max) => ({ min, max: Math.max(max, budget) * 1.1 })
                : "nice",
          },
        ]}
        grid={{ horizontal: true }}
        hideLegend={series.length < 2}
        series={series.map((one) => ({
          ...one,
          stack: "spent",
          valueFormatter: formatMoney,
        }))}
        // A thin gap between the parts of a bar
        sx={{
          "& .MuiBarChart-element": {
            stroke: theme.palette.background.paper,
            strokeWidth: 1,
          },
        }}
      >
        {budget > 0 && (
          <ChartsReferenceLine
            y={budget}
            lineStyle={{
              stroke: theme.palette.text.primary,
              strokeDasharray: "6 4",
            }}
          />
        )}
      </BarChart>
    </>
  );
}
