import { useState } from "react";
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
  TextField,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import { copyFile } from "../../Backups/deviceCopies";
import { sendBackupFile, waitForRestore } from "../../Backups/restoreBackup";
import { keepRestoreCode } from "../../Backups/restoreCode";

// Settings > Backups' restore (docs/features/device-backups.md, phase 3): one of
// the server's backups ({ kind: "server", name, when }), a copy on this device
// ({ kind: "device", installID, name, when }) or a file ({ kind: "file" }).
// It asks for the passphrase and for "restore" to be typed, sends the request,
// then waits while the backend restores and restarts, and reloads the app.
const CONFIRM_WORD = "restore";

export default function RestoreDialog({ source, onClose }) {
  const [file, setFile] = useState(null);
  const [passphrase, setPassphrase] = useState("");
  const [confirm, setConfirm] = useState("");
  const [phase, setPhase] = useState("ask");
  const [error, setError] = useState(null);

  const what = source.kind === "file" ? "the backup in the file you choose" : `the backup from ${source.when}`;
  const ready = passphrase !== "" && confirm.trim().toLowerCase() === CONFIRM_WORD && (source.kind !== "file" || file);

  async function restore(event) {
    event.preventDefault();
    if (!ready) return;
    setPhase("sending");
    setError(null);
    try {
      if (source.kind === "server") {
        const body = { name: source.name, passphrase };
        keepRestoreCode((await fetchWrapper({ method: "POST", url: "backups/restore/server", body })).code);
      } else {
        const backup = source.kind === "device" ? await copyFile(source.installID, source.name) : file;
        await sendBackupFile("backups/restore", backup, passphrase);
      }
    } catch (sendError) {
      setError(sendError.message);
      setPhase("ask");
      return;
    }
    setPhase("restoring");
    const result = await waitForRestore();
    setPhase(result);
    // Signed out by the restore: the app opens again on the sign-in screen
    if (result === "restored") setTimeout(() => window.location.assign("/"), 3000);
  }

  const busy = phase === "sending" || phase === "restoring";
  return (
    <Dialog
      open
      onClose={busy || phase === "restored" ? undefined : onClose}
      slotProps={{ paper: { component: "form", onSubmit: restore } }}
    >
      <DialogTitle>Restore a backup</DialogTitle>
      <DialogContent>
        {phase === "ask" || phase === "sending" ? (
          <Stack spacing={2}>
            <DialogContentText>
              This replaces the whole budget with {what}. The budget as it is now is backed up first, so this
              can be undone the same way. Everyone in the household is signed out and signs in again with their
              passkey.
            </DialogContentText>
            {error && <Alert severity="error">{error}</Alert>}
            {source.kind === "file" && (
              <Button variant="outlined" component="label">
                {file ? file.name : "Choose a backup file (.sql.gz.enc)"}
                <input
                  hidden
                  type="file"
                  accept=".enc"
                  aria-label="Backup file"
                  onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                />
              </Button>
            )}
            <TextField
              label="Passphrase"
              type="password"
              autoFocus
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
              helperText="The household's passphrase the backup was made with."
              slotProps={{ htmlInput: { autoComplete: "off" } }}
            />
            <TextField
              label={`Type "${CONFIRM_WORD}" to go ahead`}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              slotProps={{ htmlInput: { autoComplete: "off" } }}
            />
          </Stack>
        ) : phase === "restoring" ? (
          <Stack spacing={2} role="status">
            <DialogContentText>Restoring… The budget is back in a minute or two.</DialogContentText>
            <LinearProgress />
          </Stack>
        ) : phase === "restored" ? (
          <Alert severity="success" role="status">
            Restored. The app opens again in a moment, for you to sign in.
          </Alert>
        ) : phase === "failed" ? (
          <Alert severity="error" role="status">
            The restore didn&apos;t work, and the budget is as it was. After you sign in again, Settings › Backups
            says why.
          </Alert>
        ) : (
          <Alert severity="warning" role="status">
            The server didn&apos;t say how the restore went. Reload the app in a few minutes; if it doesn&apos;t
            open, look at the backup and backend containers&apos; logs.
          </Alert>
        )}
      </DialogContent>
      <DialogActions>
        {phase === "ask" || phase === "sending" ? (
          <>
            <Button onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" color="error" variant="contained" disabled={!ready} loading={phase === "sending"}>
              Restore
            </Button>
          </>
        ) : (
          phase !== "restoring" && <Button onClick={() => window.location.assign("/")}>Reload the app</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
