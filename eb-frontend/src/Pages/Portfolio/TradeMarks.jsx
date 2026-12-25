// A holding's buys and sales on its charts: a triangle per buy (pointing up)
// and sale (pointing down), whose tooltip says what was traded.
import { DateTime } from "luxon";
import { Tooltip, useTheme } from "@mui/material";
import { useXScale, useYScale } from "#mui-x/charts";
import { formatOwnCurrency, formatShares } from "./portfolioFormat";

const MARK_SIZE = 7;

/** What a mark's tooltip says: "Bought 10 at $30.12 · TFSA · Dec 1, 2022" */
function markText(mark, accountName, currency) {
  const verb = mark.activityType === "buy" ? "Bought" : "Sold";
  const price = formatOwnCurrency(mark.activityPrice, currency);
  const date = DateTime.fromISO(mark.activityDate).toLocaleString(
    DateTime.DATE_MED,
  );
  return `${verb} ${formatShares(mark.activityQuantity)} at ${price} · ${accountName} · ${date}`;
}

/**
 * `marks` are the trades' activities with where they go on the chart's axes
 * (`x`, `y`), `accountName(id)` an account's name and `currency` the
 * security's
 */
export default function TradeMarks({ marks, accountName, currency }) {
  const xScale = useXScale();
  const yScale = useYScale();
  const theme = useTheme();
  return (
    <g>
      {marks.map((mark) => {
        const x = xScale(mark.x);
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
