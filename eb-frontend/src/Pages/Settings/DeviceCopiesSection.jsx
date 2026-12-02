import { useEffect, useState } from "react";
import { useRevalidator } from "react-router";
import {
  Alert,
  Button,
  FormControlLabel,
  List,
  ListItem,
  ListItemText,
  Stack,
  Switch,
  Typography,
} from "@mui/material";
import {
  copiesSupported,
  copiesTurnedOff,
  copyFile,
  deleteInstallCopies,
  heldCopies,
  setCopiesOn,
  syncCopies,
} from "../../Backups/deviceCopies";
import {
  backupTime,
  copiesAreStale,
  deviceText,
} from "../../Backups/deviceCopiesRules";
import { whenText } from "./updatesText";

// Settings > Backups' copies on devices (docs/features/device-backups.md, phase
// 2): this device's copies (Backups/deviceCopies.js) with its switch, Copy
// now, Save to a file and Restore (`onRestore`, the page's RestoreDialog),
// then every device that reported copies (GET /api/backups' `devices`).

// Saves a copy through a link to its bytes, as a download does
async function saveToFile(installID, name) {
  const file = await copyFile(installID, name);
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.enc`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export function DeviceCopiesSections({
  installID,
  passphraseSetAt,
  backups,
  devices,
}) {
  const revalidator = useRevalidator();
  const supported = copiesSupported();
  const [held, setHeld] = useState(null);
  const [on, setOn] = useState(() => !copiesTurnedOff());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  // Checks at once when the page opens and when the passphrase changes, so
  // a new passphrase's copies don't wait for the next check
  useEffect(() => {
    if (!supported) return;
    let current = true;
    syncCopies({ force: true })
      .then(async (copies) => {
        if (!current) return;
        setHeld(copies ?? (await heldCopies()));
        if (copies) await revalidator.revalidate();
      })
      .catch((syncError) => current && setError(syncError.message));
    return () => {
      current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- revalidator is a new object each render
  }, [supported, passphraseSetAt]);

  async function run(action) {
    setBusy(true);
    setError(null);
    try {
      setHeld((await action()) ?? (await heldCopies()));
      await revalidator.revalidate();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  }

  const devicesSection = (
    <DevicesSection
      devices={devices}
      backups={backups}
      passphraseSetAt={passphraseSetAt}
      thisDeviceID={held?.deviceID}
    />
  );

  if (!supported)
    return (
      <>
        <Section title="This device">
          <Typography>
            This browser can&apos;t keep copies of the backups.
          </Typography>
        </Section>
        {devicesSection}
      </>
    );

  const mine =
    held?.installs.find((install) => install.installID === installID)?.files ??
    [];
  const others =
    held?.installs.filter((install) => install.installID !== installID) ?? [];

  return (
    <>
      <Section title="This device">
        <Typography sx={{ color: "text.secondary" }}>
          While a passphrase is set, this device keeps encrypted copies of the
          newest backup, one a week older and one a month older, and checks for
          a new one each time the app opens (every few hours at most). They stay
          in this browser&apos;s storage for the app: clearing the site&apos;s
          data or uninstalling the app removes them.
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack
          direction="row"
          spacing={2}
          sx={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <FormControlLabel
            label="Keep copies on this device"
            control={
              <Switch
                checked={on}
                disabled={busy}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setOn(checked);
                  run(() => setCopiesOn(checked));
                }}
              />
            }
          />
          <Button
            onClick={() => run(() => syncCopies({ force: true }))}
            disabled={busy || !on || !passphraseSetAt}
            loading={busy}
          >
            Copy now
          </Button>
        </Stack>
        {mine.length > 0 && (
          <List dense disablePadding aria-label="Copies on this device">
            {mine.map((name) => (
              <CopyRow
                key={name}
                installID={installID}
                name={name}
                time={backupTime(name, backups)}
                onError={setError}
              />
            ))}
          </List>
        )}
        {others.map((install) => (
          <Stack key={install.installID} spacing={1}>
            <Typography>
              Copies of another budget, from before this one was installed. Keep
              them until you&apos;ve restored the one you want.
            </Typography>
            <List dense disablePadding aria-label="Copies of another budget">
              {install.files.map((name) => (
                <CopyRow
                  key={name}
                  installID={install.installID}
                  name={name}
                  time={backupTime(name, [])}
                  onError={setError}
                />
              ))}
            </List>
            <div>
              <Button
                color="error"
                disabled={busy}
                onClick={() =>
                  run(() => deleteInstallCopies(install.installID))
                }
              >
                Delete these copies
              </Button>
            </div>
          </Stack>
        ))}
      </Section>
      {devicesSection}
    </>
  );
}

function CopyRow({ installID, name, time, onError, onRestore }) {
  const when = time ? whenText(time) : name;
  return (
    <ListItem
      disableGutters
      sx={{ pr: 24 }}
      secondaryAction={
        <Stack direction="row">
          <Button
            aria-label={`Save the copy from ${when} to a file`}
            onClick={() => saveToFile(installID, name).catch((saveError) => onError(saveError.message))}
          >
            Save to a file
          </Button>
          <Button
            aria-label={`Restore the copy from ${when}`}
            onClick={() => onRestore({ kind: "device", installID, name, when })}
          >
            Restore
          </Button>
        </Stack>
      }
    >
      <ListItemText primary={when} />
    </ListItem>
  );
}

function DevicesSection({ devices, backups, passphraseSetAt, thisDeviceID }) {
  if (!passphraseSetAt && devices.length === 0) return null;
  return (
    <Section title="Copies on devices">
      {passphraseSetAt && copiesAreStale(devices, backups) && (
        <Alert severity="warning">
          No device has a copy from the last week. Open the app on a phone or
          computer to make one.
        </Alert>
      )}
      {devices.length > 0 && (
        <List dense disablePadding>
          {devices.map((device) => (
            <ListItem key={device.deviceID} disableGutters>
              <ListItemText
                primary={`${device.label} (${device.userEmail})${device.deviceID === thisDeviceID ? " · this device" : ""}`}
                secondary={`${deviceText(device, backups)} · checked ${whenText(device.seenAt)}`}
              />
            </ListItem>
          ))}
        </List>
      )}
    </Section>
  );
}

function Section({ title, children }) {
  return (
    <Stack spacing={1} component="section" aria-label={title}>
      <Typography variant="h6" component="h3">
        {title}
      </Typography>
      {children}
    </Stack>
  );
}
