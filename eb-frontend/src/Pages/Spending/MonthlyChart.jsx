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
 * The 12 months as bars: what came in beside what was spent, or what was spent
 * from the `selected` group or envelope in its `colour`, against its monthly
 * budget (a dashed line)
 */
export default function MonthlyChart({ report, selected, colour }) {
  // Privacy mode hides the axis's labels and the tooltips' amounts
  const amountsHidden = usePrivacyMode();
  const theme = useTheme();
  const isSmall = usePageMediaQuery("down", "sm");
  const budget = selected?.budget ?? 0;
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
            data: report.months,
            scaleType: "band",
            valueFormatter: (month, { location }) => inWords(month, location),
            categoryGapRatio: 0.3,
            barGapRatio: 0.1,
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
        hideLegend={Boolean(selected)}
        series={
          selected
            ? [
                {
                  data: selected.spent,
                  label: "Spent",
                  color: colour,
                  valueFormatter: formatMoney,
                },
              ]
            : [
                {
                  data: report.income,
                  label: "Came in",
                  color: theme.palette.success.main,
                  valueFormatter: formatMoney,
                },
                {
                  data: report.spent,
                  label: "Spent",
                  color: theme.palette.grey[theme.palette.mode === "dark" ? 500 : 600],
                  valueFormatter: formatMoney,
                },
              ]
        }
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
