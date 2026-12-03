import { Box, LinearProgress, Typography } from "@mui/material";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { formatMoney, getCurrencyColour } from "../../utils/common";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { envelopeCardText } from "./envelopeCardText";

/**
 * A Dashboard row in the grid's list view (phones). A group's header row is a
 * slim heading with the group's balance; an envelope shows its name and
 * balance, then the month's details and a bar for how much of its monthly
 * budget was moved in (see envelopeCardText).
 */
export function EnvelopeCard({ row }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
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

  const { title, details, progress } = envelopeCardText(row);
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
          {formatMoney(row.Balance || 0)}
        </Typography>
      </Box>
      <Typography variant="body2" noWrap sx={{ color: "text.secondary" }}>
        {details}
      </Typography>
      {progress !== null && (
        <LinearProgress
          variant="determinate"
          value={progress * 100}
          color={progress >= 1 ? "success" : "warning"}
          aria-label={`${Math.round(progress * 100)}% of the monthly budget moved in`}
          sx={{ height: 3, borderRadius: 2, mt: 0.25 }}
        />
      )}
    </Box>
  );
}
