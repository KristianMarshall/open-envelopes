// The strip at the top of every page while the sample budget shows
// (sampleMode.js): says nothing here is saved, and Leave goes back to the
// user's own budget. MainLayout renders it above the page; it scrolls with the
// page. A light tint of the user's accent (the theme's primary), so it fits
// their colours in light and dark. Its height is fixed, so MainLayout can give
// it to full-height tables as --sample-banner (SAMPLE_BANNER_HEIGHT; they take
// it off, like a Settings title); on a phone the text wraps to two lines
// within it. It is only as wide as its text, so it never reaches under the
// docked Accounts panel, which covers the right of <main>.
import { Alert, Button, alpha } from "@mui/material";
import { SAMPLE_BANNER_HEIGHT, leaveSampleBudget } from "./sampleMode";

export default function SampleBanner() {
  return (
    <Alert
      severity="info"
      color="primary"
      variant="outlined"
      // The getting-started tours point at it (tours.js)
      data-tour="sample-banner"
      action={
        <Button color="primary" size="small" onClick={() => leaveSampleBudget()}>
          Leave
        </Button>
      }
      sx={{
        height: SAMPLE_BANNER_HEIGHT - 8,
        boxSizing: "border-box",
        width: "fit-content",
        maxWidth: "100%",
        alignItems: "center",
        mb: 1,
        py: 0,
        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
        "& .MuiAlert-message": { py: 0, lineHeight: 1.3, overflow: "hidden" },
        "& .MuiAlert-action": { pt: 0 },
      }}
    >
      You&apos;re looking at a sample budget. Nothing here is saved.
    </Alert>
  );
}
