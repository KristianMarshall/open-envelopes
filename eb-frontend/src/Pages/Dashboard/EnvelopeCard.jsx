import { Box, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import CoverButton from "./CoverButton";
import WhatsLeftBar from "./WhatsLeftBar";
import { envelopeCardText, monthInWords } from "./envelopeCardText";

/**
 * A Dashboard row in the grid's list view (phones). A group's header row is a
 * slim heading with the group's balance; an envelope shows its name and what
 * it has left, then what was spent and a bar for how much is left, or, when it
 * is overspent, a button to cover it (see envelopeCardText).
 */
export function EnvelopeCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const { endDate } = useLoaderData();
  if (row.header)
    return (
      <Box
        sx={{
          width: "100%",
          height: "100%",
          px: LIST_VIEW_CARD_PADDING,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}
      >
        <Typography variant="body2" noWrap sx={{ fontWeight: "bold" }}>
          {row.Envelope}
        </Typography>
        <Typography variant="body2" sx={{ flexShrink: 0 }}>
          {formatMoney(row.groupBalance ?? 0)}
        </Typography>
      </Box>
    );

  const { title, amount, details } = envelopeCardText(
    row,
    monthInWords(endDate),
  );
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
        gap: 0.25,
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
            color: getCurrencyColour(row.Balance),
          }}
        >
          {amount}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
          {details}
        </Typography>
        <CoverButton row={row} showAmount />
      </Box>
      {/* Along the bottom of the whole card, as in the table (Dashboard.jsx) */}
      <WhatsLeftBar
        row={row}
        sx={{ position: "absolute", left: 0, right: 0, bottom: 0 }}
      />
    </Box>
  );
}
