// The chip in the top bar while the sample budget shows (sampleMode.js): says
// this is a sample and nothing is saved, and Leave goes back to the user's own
// budget. Topbar renders it between the title and the icons. It is outlined in
// the top bar's own text colour and Leave is filled with it, so both fit the
// user's accent in light and dark. It says "Sample" alone on a phone, where the
// bar is crowded. In the public demo there's no budget to go back to, so it says
// "Demo", and Get it opens the website's ways to have one, in a new tab so the
// demo stays as it is.
import { Box, Button, Tooltip, Typography, alpha, useMediaQuery } from "@mui/material";
import { isDemo, leaveSampleBudget } from "./sampleMode";

const GET_IT_URL = "https://openenvelopes.ca/pricing/";

export default function SampleBanner() {
  const isSmall = useMediaQuery((theme) => theme.breakpoints.down("sm"));
  return (
    <Box
      role="group"
      aria-label={`${isDemo ? "Demo" : "Sample"} budget. Nothing here is saved.`}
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
      <Tooltip title={`You're looking at a ${isDemo ? "demo" : "sample budget"}. Nothing here is saved.`}>
        <Typography component="span" variant="inherit" sx={{ fontWeight: 500 }}>
          {isDemo ? "Demo" : isSmall ? "Sample" : "Sample budget"}
        </Typography>
      </Tooltip>
      <Button
        variant="contained"
        size="small"
        {...(isDemo
          ? { component: "a", nativeButton: false, href: GET_IT_URL, target: "_blank", rel: "noopener" }
          : { onClick: () => leaveSampleBudget() })}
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
        {isDemo ? "Get it" : "Leave"}
      </Button>
    </Box>
  );
}
