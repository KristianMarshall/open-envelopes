import { Box, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { accountCardText } from "./accountRows";
import { usePrivacyMode } from "../../Privacy/privacyMode";

/**
 * An account's row in Settings > Accounts' list view (phones): the name and,
 * for a budget account, its starting balance; then the kind, whether it is
 * hidden and, for an investment account, its Net Worth item (see
 * accountCardText).
 */
export function AccountCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { netWorthItems = [] } = useLoaderData();
  const netWorthName = netWorthItems.find(
    (item) => item.netWorthCatID === row.netWorthCatID,
  )?.netWorthCatName;
  const { title, amount, details } = accountCardText(row, netWorthName);
  return (
    <Box
      // The getting-started tour points at the first card (tours.js)
      data-tour="card"
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.25,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography sx={{ fontWeight: "bold", flexShrink: 0 }}>
          {amount}
        </Typography>
      </Box>
      <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
        {details}
      </Typography>
    </Box>
  );
}
