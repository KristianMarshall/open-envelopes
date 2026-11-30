// The "Updates and backups" section of Settings > Display, saved for the
// whole install (GET/PATCH /api/updates, read by the main loader): the hourly
// update check, automatic updates at night (only while the updater container
// reports), Update now (InstallUpdateDialog.jsx, while the updater reports
// and a newer version is out), what the last update did and when the last
// backup ran (only where a backup service reports). The lines' text is in
// updatesText.js.
import { Alert, Box, Button, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import packageInfo from "../../../package.json";
import InstallUpdateDialog from "../../Components/Topbar/InstallUpdateDialog";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { isNewerVersion } from "../../utils/version";
import { backupFailureText, backupText, lastUpdateText } from "./updatesText";

const captionSx = { color: "text.secondary" };

// A switch that PATCHes /api/updates with bodyFor(checked) and shows the
// value being saved at once (pending; null when idle, so a failed save shows
// the saved value again). After a save it stays until the loader's value
// matches: the router applies revalidated data in a transition, after this
// component's own state, so clearing it when the save ends showed the old
// value for a moment (a click then could turn it back)
function SettingSwitch({ label, saved, disabled, bodyFor, children }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null);
  if (pending !== null && pending === saved) setPending(null);

  async function change(checked) {
    setPending(checked);
    try {
      await fetchWrapper({ method: "PATCH", url: "updates", body: bodyFor(checked) });
      setError(null);
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
      setPending(null);
    }
  }

  return (
    <Stack spacing={0.5}>
      {error && <Alert severity="error">{error}</Alert>}
      <FormControlLabel
        label={label}
        disabled={disabled}
        control={<Switch checked={pending ?? saved} onChange={(event) => change(event.target.checked)} />}
      />
      <Typography variant="caption" component="p" sx={captionSx}>
        {children}
      </Typography>
    </Stack>
  );
}

function LastUpdate({ last }) {
  const text = lastUpdateText(last);
  if (!text) return null;
  if (last.result === "updated") return <Typography variant="body2">{text}</Typography>;
  return <Alert severity={last.result === "rolled-back" ? "warning" : "error"}>{text}</Alert>;
}

// Shown while the newest version is newer than the one the updater says runs
// (as the backend checks; this page's own when the install has no label)
function InstallNow({ updates }) {
  const [open, setOpen] = useState(false);
  if (!isNewerVersion(updates.latest, updates.autoUpdate.running || packageInfo.version)) return null;
  return (
    <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
      <Typography variant="body2">Version {updates.latest} is available.</Typography>
      <Box>
        <Button variant="outlined" size="small" onClick={() => setOpen(true)}>
          {updates.installing ? "Updating…" : "Update now"}
        </Button>
      </Box>
      {open && (
        <InstallUpdateDialog
          version={updates.latest}
          installing={updates.installing}
          onClose={() => setOpen(false)}
        />
      )}
    </Stack>
  );
}

function LastBackup({ backup }) {
  const failure = backupFailureText(backup);
  if (failure) return <Alert severity="warning">{failure}</Alert>;
  return <Typography variant="body2">{backupText(backup)}</Typography>;
}

export default function UpdatesSection() {
  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const { enabled = true, autoUpdate = null, backup = null } = updates ?? {};

  return (
    <Stack spacing={1} component="section" aria-labelledby="updates-and-backups">
      <Typography id="updates-and-backups" variant="h6" component="h3">
        Updates and backups
      </Typography>
      <SettingSwitch label="Check for updates" saved={enabled} bodyFor={(checked) => ({ enabled: checked })}>
        Every hour the server asks GitHub whether a newer version is out, and the version in the top bar gets a
        dot when one is. Nothing about your budget is sent. Saved for everyone using this budget.
      </SettingSwitch>
      {autoUpdate && (
        <SettingSwitch
          label="Install updates automatically at night"
          saved={autoUpdate.enabled}
          disabled={!enabled}
          // The household's time zone decides when night is
          bodyFor={(checked) =>
            checked
              ? { autoUpdate: true, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
              : { autoUpdate: false }
          }
        >
          {enabled
            ? "Between 2 and 5 a.m. in your time zone, a new version installs itself after a backup. If it doesn't start, the budget goes back to the version before. Saved for everyone using this budget."
            : "Turn on Check for updates first: that's how the server learns of a new version."}
        </SettingSwitch>
      )}
      {autoUpdate && <InstallNow updates={updates} />}
      {autoUpdate && <LastUpdate last={autoUpdate.last} />}
      {backup && <LastBackup backup={backup} />}
    </Stack>
  );
}
