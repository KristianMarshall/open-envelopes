// Update now (plan: docs/features/update-now-and-reload.md), opened from the top
// bar's update box (UpdateNotice.jsx) and Settings > Display and updates
// (UpdatesSection.jsx). It asks first, then POST /api/updates/install asks
// the updater container to install the newest version at once, and the dialog
// shows "Updating…" until the updater reports a result (installUpdate.js):
// updated, it reloads into the new version (serviceWorker.js); rolled back or
// needing help, it shows the updater's message. Opened while an update runs
// (`installing` from GET /api/updates, another tab's), it starts at
// "Updating…". Mount it only while open, so it starts fresh.
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  LinearProgress,
  Stack,
} from "@mui/material";
import { useRevalidator } from "react-router";
import { lastUpdateText } from "../../Pages/Settings/updatesText";
import { reloadWhenInstalled } from "../../serviceWorker";
import { apiUrl, fetchWrapper } from "../../utils/api";
import { updateResult } from "./installUpdate";

const POLL_MS = 5000;
// Longer than an update takes, data changes included
const SLOW_MS = 15 * 60 * 1000;

export default function InstallUpdateDialog({ version, installing, onClose }) {
  const revalidator = useRevalidator();
  const [since, setSince] = useState(installing?.since ?? null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [slow, setSlow] = useState(false);
  const target = installing?.version ?? version;

  // While it runs, the backend and the page's own server restart: failed
  // requests are expected, so they go through plain fetch (no error shown)
  useEffect(() => {
    if (!since || result) return;
    const timer = setInterval(async () => {
      if (Date.now() - Date.parse(since) > SLOW_MS) setSlow(true);
      try {
        const response = await fetch(apiUrl("updates"), {
          credentials: "include",
          headers: { Accept: "application/json" },
        });
        if (!response.ok) return;
        const done = updateResult(await response.json(), since);
        if (done) setResult(done);
      } catch {
        // The budget is restarting; the next poll tries again
      }
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [since, result]);

  useEffect(() => {
    if (result?.result === "updated") reloadWhenInstalled();
  }, [result]);

  async function install() {
    setSending(true);
    try {
      const answer = await fetchWrapper({ method: "POST", url: "updates/install" });
      setSince(answer.installing.since);
      setError(null);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  }

  const failed = result && result.result !== "updated";
  const canClose = !since || slow || failed;
  const close = () => {
    if (failed) revalidator.revalidate();
    onClose();
  };

  if (!since)
    return (
      <Dialog open onClose={close} aria-labelledby="install-update-title">
        <DialogTitle id="install-update-title">Install version {target} now?</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {error && <Alert severity="error">{error}</Alert>}
            <DialogContentText>
              The budget is unavailable for a few minutes while it updates. A backup is made first, and if the new
              version doesn&apos;t start, the budget goes back to this one.
            </DialogContentText>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={close}>Cancel</Button>
          <Button variant="contained" onClick={install} disabled={sending}>
            Update now
          </Button>
        </DialogActions>
      </Dialog>
    );

  return (
    <Dialog
      open
      // No onClose while the update runs: Escape and a click outside do nothing
      onClose={canClose ? close : undefined}
      aria-labelledby="install-update-title"
    >
      <DialogTitle id="install-update-title">
        {result?.result === "updated" ? `Updated to ${target}` : failed ? "The update didn't finish" : `Updating to ${target}…`}
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {!result && <LinearProgress aria-label="Updating" />}
          {result?.result === "updated" && <DialogContentText>Reloading into the new version…</DialogContentText>}
          {failed && (
            <Alert severity={result.result === "rolled-back" ? "warning" : "error"}>{lastUpdateText(result)}</Alert>
          )}
          {!result && (
            <DialogContentText>
              The budget will be back in a few minutes. This page reloads by itself when it&apos;s done.
            </DialogContentText>
          )}
          {!result && slow && (
            <Alert severity="warning">
              This is taking longer than usual. update.log in the budget&apos;s folder says what&apos;s happening.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      {canClose && (
        <DialogActions>
          <Button onClick={close}>Close</Button>
        </DialogActions>
      )}
    </Dialog>
  );
}
