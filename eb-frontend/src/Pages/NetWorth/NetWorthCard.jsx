import { Box, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { netWorthCardText } from "./netWorthCardText";

/**
 * An entry in the grid's list view (phones): the item and the amount, then the
 * date and memo (see netWorthCardText).
 */
export function NetWorthCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { netWorthCategoryMap } = useLoaderData();
  const { title, details } = netWorthCardText(row, netWorthCategoryMap);

  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography
          sx={{
            fontWeight: "bold",
            flexShrink: 0,
            color: getCurrencyColour(row.netWorthAmt),
          }}
        >
          {formatMoney(row.netWorthAmt)}
        </Typography>
      </Box>
      <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
        {row.portfolioAccountID == null ? details : `${details} · From Portfolio`}
      </Typography>
    </Box>
  );
}
