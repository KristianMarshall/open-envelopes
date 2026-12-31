import { Check, Close } from "@mui/icons-material";
import { Box, Button, IconButton, Typography } from "@mui/material";
import { DateTime } from "luxon";
import { usePrivacyMode } from "../../Privacy/privacyMode";
import { formatMoney } from "../../utils/common";

/** Whether the bill's envelope has the money for it */
function envelopeText({ envelope, amount, ready, short }) {
  if (short) return `${formatMoney(short)} short in ${envelope}`;
  if (ready >= amount) return `Ready in ${envelope}`;
  return `${formatMoney(ready)} so far in ${envelope}`;
}

/**
 * A bill or payday (bills.js) of the list beside the calendar. `onCover`,
 * `onAccept` and `onRefuse` get the bill.
 */
export default function ComingUpLine({ item, onCover, onAccept, onRefuse }) {
  // Re-renders when privacy mode flips: it shows amounts
  usePrivacyMode();
  const isPayday = item.state === "payday";
  const isSuggested = item.state === "suggested";
  const date = DateTime.fromISO(item.date);
  return (
    <Box
      component="li"
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        py: 1,
        "&:not(:last-of-type)": { borderBottom: 1, borderColor: "divider" },
      }}
    >
      <Box sx={{ width: 36, textAlign: "center", flexShrink: 0 }}>
        <Typography
          variant="caption"
          sx={{ display: "block", lineHeight: 1.2, color: "text.secondary" }}
        >
          {date.toFormat("LLL")}
        </Typography>
        <Typography sx={{ fontWeight: "bold", lineHeight: 1.2 }}>
          {date.day}
        </Typography>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
          <Typography noWrap sx={{ minWidth: 0 }}>
            {isSuggested && "✨ "}
            {item.name}
          </Typography>
          <Typography
            sx={{ flexShrink: 0, color: isPayday ? "success.main" : undefined }}
          >
            {isPayday && "+"}
            {item.varies && "about "}
            {formatMoney(item.amount)}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
          <Typography
            variant="body2"
            noWrap
            sx={{
              flex: 1,
              minWidth: 0,
              color: item.short ? "error.main" : "text.secondary",
            }}
          >
            {isPayday ? "Fills your envelopes" : envelopeText(item)}
          </Typography>
          {item.short > 0 && (
            <Button
              size="small"
              variant="outlined"
              aria-label={`Cover ${formatMoney(item.short)} in ${item.envelope}`}
              onClick={() => onCover(item)}
              sx={{ textTransform: "none", py: 0.25 }}
            >
              Cover
            </Button>
          )}
          {item.isNext && (
            <>
              <IconButton
                size="small"
                color="primary"
                aria-label={`Add ${item.name}`}
                onClick={() => onAccept(item)}
              >
                <Check fontSize="small" />
              </IconButton>
              <IconButton
                size="small"
                aria-label={`Leave out ${item.name}`}
                onClick={() => onRefuse(item)}
              >
                <Close fontSize="small" />
              </IconButton>
            </>
          )}
        </Box>
      </Box>
    </Box>
  );
}
