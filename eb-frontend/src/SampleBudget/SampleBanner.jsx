// The chip in the top bar while the sample budget shows (sampleMode.js): says
// this is a sample and nothing is saved, and Leave goes back to the user's own
// budget. Topbar renders it between the title and the icons. It is outlined in
// the top bar's own text colour and Leave is filled with it, so both fit the
// user's accent in light and dark. It says "Sample" alone on a phone, where the
// bar is crowded.
import { Box, Button, Tooltip, Typography, alpha, useMediaQuery } from "@mui/material";
import { leaveSampleBudget } from "./sampleMode";

export default function SampleBanner() {
  const isSmall = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  return (
    <Box
      role="group"
      aria-label="Sample budget. Nothing here is saved."
      // The getting-started tours point at it (tours.js)
      data-tour="sample-banner"
      sx={{
        display: "flex",
        alignItems: "center",
        flexShrink: 0,
        mr: { xs: 0.5, sm: 1 },
        gap: { xs: 0.75, sm: 1 },
        pl: { xs: 1, sm: 1.5 },
        pr: 0.5,
        py: 0.375,
        border: 1,
        borderColor: "currentColor",
        borderRadius: 4,
        typography: "body2",
        whiteSpace: "nowrap",
      }}
    >
      <Tooltip title="You're looking at a sample budget. Nothing here is saved.">
        <Typography component="span" variant="inherit" sx={{ fontWeight: 500 }}>
          {isSmall ? "Sample" : "Sample budget"}
        </Typography>
      </Tooltip>
      <Button
        variant="contained"
        size="small"
        onClick={() => leaveSampleBudget()}
        sx={(theme) => ({
          minWidth: 0,
          px: { xs: 1, sm: 1.5 },
          py: 0.125,
          borderRadius: 4,
          textTransform: "none",
          typography: "body2",
          fontWeight: 700,
          color: theme.palette.topBar.main,
          bgcolor: theme.palette.topBar.contrastText,
          "&:hover": { bgcolor: alpha(theme.palette.topBar.contrastText, 0.85) },
        })}
      >
        Leave
      </Button>
    </Box>
  );
}
