// The fresh install's other way in (docs/features/device-backups.md, phase 3):
// instead of creating the first account, restore a backup saved from
// Settings > Backups (a downloaded file, or "Save to a file" from a device's
// copy). Login.jsx shows it while nobody has registered. It needs the setup
// code like registration (`askCode`), sends POST /api/register/restore, waits
// while the backend restores and restarts (Backups/restoreBackup.js), then
// reloads: the restored household signs in with its passkeys, or makes new
// ones at a new address (AfterRestore.jsx).
import { useState } from "react";
import { Alert, Button, LinearProgress, Stack, TextField, Typography } from "@mui/material";
import { sendBackupFile, waitForRestore } from "../../Backups/restoreBackup";

export default function RestoreOnSetup({ askCode, initialCode = "", onBack }) {
  const [code, setCode] = useState(initialCode);
  const [file, setFile] = useState(null);
  const [passphrase, setPassphrase] = useState("");
  const [phase, setPhase] = useState("ask");
  const [error, setError] = useState(null);

  async function restore(event) {
    event.preventDefault();
    if (askCode && !code.trim()) return setError("Enter the setup code.");
    if (!file) return setError("Choose the backup file.");
    if (!passphrase) return setError("Type the passphrase.");
    setError(null);
    setPhase("sending");
    try {
      await sendBackupFile(
        "register/restore",
        file,
        passphrase,
        askCode ? { "x-setup-code": encodeURIComponent(code.trim()) } : {},
      );
    } catch (sendError) {
      setError(sendError.message);
      setPhase("ask");
      return;
    }
    setPhase("restoring");
    const result = await waitForRestore();
    setPhase(result);
    if (result === "restored") setTimeout(() => window.location.reload(), 3000);
  }

  if (phase === "restoring")
    return (
      <Stack spacing={2} role="status">
        <Typography component="h1" variant="h5">
          Restoring…
        </Typography>
        <Typography>The budget is back in a minute or two.</Typography>
        <LinearProgress />
      </Stack>
    );

  if (phase === "restored")
    return (
      <Stack spacing={2} role="status">
        <Typography component="h1" variant="h5">
          Restored
        </Typography>
        <Typography>The app opens again in a moment, for you to sign in.</Typography>
      </Stack>
    );

  return (
    <Stack component="form" spacing={2} onSubmit={restore}>
      <Typography component="h1" variant="h5">
        Restore a backup
      </Typography>
      <Typography>
        Choose a backup saved from Settings › Backups (a file ending in .sql.gz.enc) and type the
        household&apos;s passphrase it was made with. The budget comes back as it was, with everyone in
        it.
      </Typography>
      {phase === "failed" && (
        <Alert severity="error">The restore didn&apos;t work. Try again, or look at the backup container&apos;s log.</Alert>
      )}
      {phase === "unknown" && (
        <Alert severity="warning">The server didn&apos;t say how the restore went. Reload in a few minutes.</Alert>
      )}
      {error && <Alert severity="error">{error}</Alert>}
      {askCode && (
        <TextField
          size="small"
          label="Setup code"
          autoComplete="off"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          helperText="Printed by the setup, and in the .env file as SETUP_CODE."
        />
      )}
      <Button variant="outlined" component="label">
        {file ? file.name : "Choose the backup file"}
        <input
          hidden
          type="file"
          accept=".enc"
          aria-label="Backup file"
          onChange={(event) => setFile(event.target.files?.[0] ?? null)}
        />
      </Button>
      <TextField
        size="small"
        label="Passphrase"
        type="password"
        autoComplete="off"
        value={passphrase}
        onChange={(event) => setPassphrase(event.target.value)}
      />
      <Button type="submit" variant="contained" loading={phase === "sending"}>
        Restore
      </Button>
      <Button onClick={onBack} disabled={phase === "sending"}>
        Back to creating an account
      </Button>
    </Stack>
  );
}
