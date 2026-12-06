// The strip at the top of every page while the sample budget shows
// (sampleMode.js): says nothing here is saved, and Leave goes back to the
// user's own budget. MainLayout renders it above the page; it scrolls with the
// page. Its height is fixed, so MainLayout can give it to full-height tables
// as --sample-banner (SAMPLE_BANNER_HEIGHT; they take it off, like a Settings
// title). It is only as wide as its text, so it never reaches under the docked
// Accounts panel, which covers the right of <main>.
import { Alert, Button } from "@mui/material";
import { SAMPLE_BANNER_HEIGHT, leaveSampleBudget } from "./sampleMode";

export default function SampleBanner() {
  return (
    <Alert
      severity="info"
      variant="filled"
      action={
        <Button color="inherit" size="small" onClick={() => leaveSampleBudget()}>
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
        "& .MuiAlert-message": { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
        "& .MuiAlert-action": { pt: 0 },
      }}
    >
      Sample budget: nothing here is saved
    </Alert>
  );
}
