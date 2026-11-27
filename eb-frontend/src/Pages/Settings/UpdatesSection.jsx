// The "Updates and backups" section of Settings > Display, saved for the
// whole install (GET/PATCH /api/updates, read by the main loader): the daily
// update check, automatic updates at night (only while the updater container
// reports), what the last update did and when the last backup ran (only
// where a backup service reports). The lines' text is in updatesText.js.
import { Alert, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { backupFailureText, backupText, lastUpdateText } from "./updatesText";

const captionSx = { color: "text.secondary" };

// A switch that PATCHes /api/updates with bodyFor(checked) and shows the
// value being saved at once (pending; null when idle, so a failed save shows
// the saved value again)
function SettingSwitch({ label, saved, disabled, bodyFor, children }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  const [pending, setPending] = useState(null);

  async function change(checked) {
    setPending(checked);
    try {
      await fetchWrapper({ method: "PATCH", url: "updates", body: bodyFor(checked) });
      setError(null);
      await revalidator.revalidate();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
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
        Once a day the server asks GitHub whether a newer version is out, and the version in the top bar gets a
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
      {autoUpdate && <LastUpdate last={autoUpdate.last} />}
      {backup && <LastBackup backup={backup} />}
    </Stack>
  );
}
