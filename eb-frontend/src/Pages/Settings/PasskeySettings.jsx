// Your passkeys, the last section of Settings > Users: the signed-in user's
// passkeys with their names, when they were added and last used, whether
// they are synced, and which one this session signed in with. Add a passkey
// (on this device, a security key or a phone), rename one, or remove one
// (never the only one; removing it signs out the devices that signed in with
// it). Not undoable.
import { useState } from "react";
import { useRevalidator } from "react-router";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  TextField,
  Typography,
} from "@mui/material";
import { Key } from "@mui/icons-material";
import { fetchWrapper } from "../../utils/api";
import { createPasskey, signalAcceptedPasskeys } from "../Login/passkeyCeremonies";
import { passkeyErrorText } from "../Login/passkeyErrorText";
import { STORE_APP_PASSKEYS, inStoreApp } from "../../utils/storeApp";
import { passkeyDetails } from "./userText";
import { SettingsList, SettingsRow } from "./SettingsList";

const nameOf = (passkey) => passkey.name || "Passkey";

// Asks for a name: for a new passkey (then makes it) or a rename
function NameDialog({ title, initialName = "", action, onSave, onClose }) {
  const [name, setName] = useState(initialName);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const save = async (event) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSave(name.trim() || null);
      onClose();
    } catch (saveError) {
      const message = passkeyErrorText(saveError);
      if (message) setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={save} noValidate>
        <DialogTitle>{title}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Name"
            helperText="So you can tell your passkeys apart, e.g. Work laptop"
            value={name}
            onChange={(event) => setName(event.target.value)}
            slotProps={{ htmlInput: { maxLength: 64 } }}
            autoFocus
            fullWidth
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {action}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function PasskeySettings({ passkeys }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [renaming, setRenaming] = useState(null);
  const [removing, setRemoving] = useState(null);

  const add = async (credentialName) => {
    await createPasskey("passkeys", undefined, { credentialName });
    await revalidator.revalidate();
  };

  const rename = async (credentialName) => {
    await fetchWrapper({ method: "PATCH", url: `passkeys/${renaming.passkeyID}`, body: { credentialName } });
    await revalidator.revalidate();
  };

  const remove = async () => {
    const passkey = removing;
    setRemoving(null);
    setError(null);
    try {
      signalAcceptedPasskeys(await fetchWrapper({ method: "DELETE", url: `passkeys/${passkey.passkeyID}` }));
      await revalidator.revalidate();
    } catch (removeError) {
      setError(removeError.message);
    }
  };

  const onlyOne = passkeys.length === 1;
  return (
    <>
      <Typography variant="h6" component="h3">
        Your passkeys
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        Each passkey signs you in on its own. Add one for another device or a security key;
        a synced passkey is already on your other devices that share its password manager.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <SettingsList label="Your passkeys">
        {passkeys.map((passkey) => (
          <SettingsRow
            key={passkey.passkeyID}
            primary={
              <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                {nameOf(passkey)}
                {passkey.backedUp && <Chip size="small" label="Synced" />}
                {passkey.current && <Chip size="small" color="primary" label="Signed in with it" />}
              </Box>
            }
            secondary={passkeyDetails(passkey)}
          >
            <Button aria-label={`Rename ${nameOf(passkey)}`} onClick={() => setRenaming(passkey)}>
              Rename
            </Button>
            <Button
              color="error"
              aria-label={`Remove ${nameOf(passkey)}`}
              disabled={onlyOne}
              onClick={() => setRemoving(passkey)}
            >
              Remove
            </Button>
          </SettingsRow>
        ))}
      </SettingsList>
      {onlyOne && (
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          Your only passkey can't be removed. Add another one first.
        </Typography>
      )}
      <Box>
        {inStoreApp() ? (
          <Button variant="outlined" startIcon={<Key />} href={STORE_APP_PASSKEYS}>
            Add a passkey in your browser
          </Button>
        ) : (
          <Button variant="outlined" startIcon={<Key />} onClick={() => setAdding(true)}>
            Add a passkey
          </Button>
        )}
      </Box>

      {adding && (
        <NameDialog
          title="Add a passkey"
          action="Create passkey"
          onSave={add}
          onClose={() => setAdding(false)}
        />
      )}
      {renaming && (
        <NameDialog
          title="Rename passkey"
          initialName={renaming.name ?? ""}
          action="Save"
          onSave={rename}
          onClose={() => setRenaming(null)}
        />
      )}
      <Dialog open={Boolean(removing)} onClose={() => setRemoving(null)}>
        <DialogTitle>Remove {removing && nameOf(removing)}?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            It can't sign you in any more, and devices that signed in with it are signed out.
            This can't be undone.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoving(null)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={remove}>
            Remove
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
