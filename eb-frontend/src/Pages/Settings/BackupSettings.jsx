import SettingsColumns, { SettingsBlock } from "./SettingsColumns";
import { useState } from "react";
import { useLoaderData, useRevalidator, useRouteLoaderData } from "react-router";
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { apiUrl, fetchWrapper } from "../../utils/api";
import { routeIds } from "../../Routes/routes";
import { backupFailureText, backupText, whenText } from "./updatesText";
import { backupLabel, sizeText } from "./backupsText";
import { DeviceCopiesSections } from "./DeviceCopiesSection";
import RestoreDialog from "./RestoreDialog";

// Settings > Backups (docs/features/device-backups.md): the household's
// passphrase, which encrypts every copy of a backup that leaves the server,
// the copies on this device and on the household's others
// (DeviceCopiesSection.jsx), and the server's backups with Download; each
// backup, copy or a file can be restored (RestoreDialog.jsx). The loader is
// GET /api/backups (backupsLoader in index.js).
const MIN_PASSPHRASE = 12;

export function BackupSettings() {
  const { available, passphraseSetAt, installID, backups, devices, lastRestore } = useLoaderData();
  const [dialogOpen, setDialogOpen] = useState(false);
  // What to restore while the restore dialog is open: { kind, name, when, installID }
  const [restoring, setRestoring] = useState(null);
  // What the backup service last reported (the main loader's GET /api/updates)
  const lastBackup = useRouteLoaderData(routeIds.main)?.updates?.backup ?? null;

  return (
    <SettingsColumns width="40rem" gap={3}>
      <SettingsBlock column="left">
        <Typography sx={{ color: "text.secondary" }}>
          The server makes a backup of the budget every night. Copies that leave the server are encrypted
          with the household&apos;s passphrase, so a lost phone or a downloaded file gives nothing away.
        </Typography>

        <Stack spacing={1} component="section" aria-label="Passphrase">
          <Typography variant="h6" component="h3">
            Passphrase
          </Typography>
          {passphraseSetAt ? (
            <Typography>
              Set {whenText(passphraseSetAt)}. Files downloaded before a change still need the passphrase they
              were made with.
            </Typography>
          ) : (
            <Alert severity="info">Set a passphrase to download backups.</Alert>
          )}
          <div>
            <Button variant="outlined" onClick={() => setDialogOpen(true)}>
              {passphraseSetAt ? "Change passphrase" : "Set a passphrase"}
            </Button>
          </div>
        </Stack>

        <DeviceCopiesSections
          installID={installID}
          passphraseSetAt={passphraseSetAt}
          backups={backups}
          devices={devices}
          onRestore={setRestoring}
        />
      </SettingsBlock>

      <SettingsBlock column="right">
        <Stack spacing={1} component="section" aria-label="Backups on the server">
          <Typography variant="h6" component="h3">
            Backups on the server
          </Typography>
          {lastBackup && <LastBackup backup={lastBackup} />}
          {lastRestore && <LastRestore restore={lastRestore} />}
          {!available ? (
            <Alert severity="info">
              The app can&apos;t see the server&apos;s backups folder. It needs the backups folder mounted
              into the backend as BACKUPS_DIR (the README&apos;s compose files do this).
            </Alert>
          ) : backups.length === 0 ? (
            <Typography>No backups yet. The first is made within an hour of the server starting.</Typography>
          ) : (
            <List dense disablePadding>
              {backups.map((backup) => (
                <BackupRow
                  key={backup.name}
                  backup={backup}
                  hasPassphrase={Boolean(passphraseSetAt)}
                  onRestore={setRestoring}
                />
              ))}
            </List>
          )}
          <div>
            <Button onClick={() => setRestoring({ kind: "file" })}>Restore from a file…</Button>
          </div>
        </Stack>
      </SettingsBlock>

      {dialogOpen && <PassphraseDialog changing={Boolean(passphraseSetAt)} onClose={() => setDialogOpen(false)} />}
      {restoring && <RestoreDialog source={restoring} onClose={() => setRestoring(null)} />}
    </SettingsColumns>
  );
}

function LastBackup({ backup }) {
  const failure = backupFailureText(backup);
  if (failure) return <Alert severity="warning">{failure}</Alert>;
  return <Typography>{backupText(backup)}</Typography>;
}

// The backup container's answer to the last restore from the app
function LastRestore({ restore }) {
  const when = whenText(restore.time);
  if (restore.result === "restored") return <Typography>A backup was restored {when}.</Typography>;
  return (
    <Alert severity="warning">
      The restore {when} didn&apos;t work, and the budget stayed as it was: {restore.error}
    </Alert>
  );
}

function BackupRow({ backup, hasPassphrase, onRestore }) {
  const when = whenText(backup.time);
  const label = backupLabel(backup.name);
  return (
    <ListItem
      disableGutters
      sx={{ pr: 22 }}
      secondaryAction={
        <Stack direction="row">
          <Button
            component="a"
            nativeButton={false}
            href={apiUrl(`backups/file/${encodeURIComponent(backup.name)}`)}
            disabled={!hasPassphrase}
            aria-label={`Download the backup from ${when}`}
          >
            Download
          </Button>
          <Button
            disabled={!hasPassphrase}
            aria-label={`Restore the backup from ${when}`}
            onClick={() => onRestore({ kind: "server", name: backup.name, when })}
          >
            Restore
          </Button>
        </Stack>
      }
    >
      <ListItemText
        primary={label ? `${when} (${label})` : when}
        secondary={sizeText(backup.size)}
      />
    </ListItem>
  );
}

function PassphraseDialog({ changing, onClose }) {
  const revalidator = useRevalidator();
  const [passphrase, setPassphrase] = useState("");
  const [again, setAgain] = useState("");
  const [shown, setShown] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);

  const tooShort = passphrase.length < MIN_PASSPHRASE;
  const different = again !== passphrase;

  async function save(event) {
    event.preventDefault();
    setShown(true);
    if (tooShort || different) return;
    setSaving(true);
    setError(null);
    try {
      await fetchWrapper({ method: "PUT", url: "backups/passphrase", body: { passphrase } });
      await revalidator.revalidate();
      onClose();
    } catch (saveError) {
      setError(saveError.message);
      setSaving(false);
    }
  }

  return (
    <Dialog open onClose={saving ? undefined : onClose} slotProps={{ paper: { component: "form", onSubmit: save } }}>
      <DialogTitle>{changing ? "Change the passphrase" : "Set a passphrase"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          <DialogContentText>
            Everyone in the household uses this passphrase. Write it down somewhere safe: without it, the
            encrypted copies can&apos;t be put back. The backups on the server don&apos;t need it.
          </DialogContentText>
          {changing && (
            <DialogContentText>
              Files downloaded before the change still need the old passphrase.
            </DialogContentText>
          )}
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Passphrase"
            type="password"
            autoFocus
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
            error={shown && tooShort}
            helperText={`At least ${MIN_PASSPHRASE} characters; a few words is easiest to remember.`}
            slotProps={{ htmlInput: { autoComplete: "new-password" } }}
          />
          <TextField
            label="Passphrase again"
            type="password"
            value={again}
            onChange={(event) => setAgain(event.target.value)}
            error={shown && different}
            helperText={shown && different ? "The two don't match." : " "}
            slotProps={{ htmlInput: { autoComplete: "new-password" } }}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" variant="contained" loading={saving}>
          Save passphrase
        </Button>
      </DialogActions>
    </Dialog>
  );
}
