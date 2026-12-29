// The "Updates" section of Settings > Display, saved for the whole install
// (GET/PATCH /api/updates, read by the main loader): the hourly update check,
// automatic updates at night (only while the updater container reports),
// Check now (POST /api/updates/check), Update now (InstallUpdateDialog.jsx,
// while the updater reports and a newer version is out) and what the last
// update did. The lines' text is in
// updatesText.js; the last backup is in Settings > Backups.
import { Alert, Box, Button, FormControlLabel, Stack, Switch, Typography } from "@mui/material";
import { useState } from "react";
import { useRevalidator, useRouteLoaderData } from "react-router";
import packageInfo from "../../../package.json";
import InstallUpdateDialog from "../../Components/Sidebar/InstallUpdateDialog";
import { routeIds } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { isNewerVersion } from "../../utils/version";
import { lastUpdateText } from "./updatesText";

const captionSx = { color: "text.secondary" };

// A switch that PATCHes /api/updates with bodyFor(checked) and shows the
// value being saved at once (pending; null when idle, so a failed save shows
// the saved value again). After a save it stays until the loader's value
// matches: the router applies revalidated data in a transition, after this
// component's own state, so clearing it when the save ends showed the old
// value for a moment (a click then could turn it back)
function SettingSwitch({ label, saved, disabled, bodyFor, tour, children }) {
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
        data-tour={tour}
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

// Asks GitHub at once instead of waiting for the hourly check, and says what it found
function CheckNow({ enabled, latest }) {
  const revalidator = useRevalidator();
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState(null);

  async function check() {
    setChecking(true);
    setError(null);
    try {
      await fetchWrapper({ method: "POST", url: "updates/check" });
      await revalidator.revalidate();
      setChecked(true);
    } catch (checkError) {
      setError(checkError.message);
    } finally {
      setChecking(false);
    }
  }

  return (
    <Stack spacing={0.5}>
      <Stack direction="row" spacing={2} sx={{ alignItems: "center", flexWrap: "wrap" }}>
        <Box>
          <Button variant="outlined" size="small" onClick={check} disabled={!enabled} loading={checking}>
            Check now
          </Button>
        </Box>
        {checked && !error && (
          <Typography variant="body2" role="status">
            {isNewerVersion(latest, packageInfo.version)
              ? `Version ${latest} is out.`
              : `You have the newest version (${packageInfo.version}).`}
          </Typography>
        )}
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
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

export default function UpdatesSection() {
  const { updates } = useRouteLoaderData(routeIds.main) ?? {};
  const { enabled = true, autoUpdate = null } = updates ?? {};

  return (
    <Stack spacing={1} component="section" aria-labelledby="updates">
      <Typography id="updates" variant="h6" component="h3">
        Updates
      </Typography>
      <SettingSwitch label="Check for updates" saved={enabled} bodyFor={(checked) => ({ enabled: checked })}>
        Every hour the server asks GitHub whether a newer version is out, and the version in the sidebar gets a
        dot when one is. Nothing about your budget is sent. Saved for everyone using this budget.
      </SettingSwitch>
      <CheckNow enabled={enabled} latest={updates?.latest ?? null} />
      {autoUpdate && (
        <SettingSwitch
          label="Install updates automatically at night"
          // The getting-started tour points at it (tours.js)
          tour="auto-update"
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
    </Stack>
  );
}
