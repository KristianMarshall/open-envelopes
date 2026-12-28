// Settings > Display and updates: brings back the getting-started checklist.
// Shown while "Hide this" hid it for this user, or while an optional step is
// skipped and none is left (the button is gone). Show it again un-hides it
// for the user (PATCH /api/user/getting-started) and, when steps are skipped,
// clears the household's skips after asking (PATCH /api/setup-progress
// { skipped: [] }), then reads the user and the progress again: this tab
// gets no event for its own change.
import { Button, Stack, Typography } from "@mui/material";
import { use, useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { StateContext } from "../../Context";
import { isHidden, saveFlags } from "../../Components/GettingStarted/gettingStartedFlags";
import { gettingStartedSteps } from "../../Components/GettingStarted/gettingStartedSteps";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";

export default function GettingStartedSection() {
  const { setupProgress, updates, user } = useRouteLoaderData(routeIds.main) ?? {};
  const hidden = isHidden(user);
  const { assistantEnabled, setSnackbar } = use(StateContext);
  const { revalidate } = useRevalidator();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const { phase, nextSteps } = gettingStartedSteps(setupProgress, updates, user, assistantEnabled);
  const skippedAndNoneLeft = phase === "finished" && nextSteps.some((step) => step.skipped);
  // Skips of steps not shown here (the updates step) count too: they come
  // back as well
  const hasSkipped = Array.isArray(setupProgress?.skipped) && setupProgress.skipped.length > 0;
  if (!hidden && !skippedAndNoneLeft) return null;

  async function showAgain() {
    setBusy(true);
    try {
      if (hidden) await saveFlags({ userGettingStartedHidden: false });
      if (hasSkipped)
        await fetchWrapper({ method: "PATCH", url: "setup-progress", body: { skipped: [] } });
      await revalidate();
      setConfirming(false);
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    } finally {
      setBusy(false);
    }
  }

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
        {hidden
          ? "Hidden for you, on every device. It comes back in the bottom-right corner while steps are left."
          : "Every optional step is done or skipped."}
      </Typography>
      {confirming ? (
        <>
          <Typography variant="body2">
            Skipped steps come back for everyone in the household.
          </Typography>
          <Stack direction="row" sx={{ gap: 1 }}>
            <Button variant="contained" disabled={busy} onClick={showAgain}>
              Bring them back
            </Button>
            <Button disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
          </Stack>
        </>
      ) : (
        <Button
          variant="outlined"
          disabled={busy}
          // With nothing skipped there is nothing to ask about
          onClick={() => (hasSkipped ? setConfirming(true) : showAgain())}
        >
          Show it again
        </Button>
      )}
    </Stack>
  );
}
