// Settings > Display and updates: brings back the getting-started checklist
// that "Hide this" hid on this device. Shown only while it is hidden here.
import { Button, Stack, Typography } from "@mui/material";
import {
  setHiddenHere,
  useHiddenHere,
} from "../../Components/GettingStarted/gettingStartedFlags";

export default function GettingStartedSection() {
  const hidden = useHiddenHere();
  if (!hidden) return null;

  return (
    <Stack
      spacing={1}
      component="section"
      aria-labelledby="getting-started-section"
      sx={{ alignItems: "flex-start" }}
    >
      <Typography id="getting-started-section" variant="h6" component="h3">
        Getting started checklist
      </Typography>
      <Typography variant="body2" sx={{ color: "text.secondary" }}>
        Hidden on this device. It comes back in the bottom-right corner while
        steps of your setup are left.
      </Typography>
      <Button variant="outlined" onClick={() => setHiddenHere(false)}>
        Show it again
      </Button>
    </Stack>
  );
}
