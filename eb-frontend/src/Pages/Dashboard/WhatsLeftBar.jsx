import { LinearProgress, alpha } from "@mui/material";
import { shareLeft } from "./envelopeCardText";

/**
 * How much of an envelope's money is left this month: full before anything is
 * spent, empty once it is all gone. Nothing for an overspent envelope, whose
 * red amount says it, and for a row without money of its own.
 */
export default function WhatsLeftBar({ row, sx }) {
  const share = shareLeft(row);
  if (share === null) return null;
  const percent = Math.round(share * 100);
  return (
    <LinearProgress
      variant="determinate"
      value={percent}
      color="success"
      aria-label={`${percent}% left`}
      sx={{
        height: 4,
        // Paler than MUI's, so many full-width bars stay calm
        bgcolor: (theme) => alpha(theme.palette.success.main, 0.12),
        "& .MuiLinearProgress-bar": {
          bgcolor: (theme) => alpha(theme.palette.success.main, 0.55),
        },
        ...sx,
      }}
    />
  );
}
