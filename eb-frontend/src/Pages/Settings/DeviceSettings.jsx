// Other devices, in Settings > Users: signing in a new device by the short code
// it shows (the way for a device without a camera; the QR code opens the same
// page, /approve), and the devices signed in that way that have no passkey of
// their own, each with Sign out. Passkeys don't work in the store app's web
// view, so there this opens the browser.
import { useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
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
import { Devices } from "@mui/icons-material";
import { fetchWrapper } from "../../utils/api";
import { routes } from "../../Routes/routes";
import { STORE_APP_PASSKEYS, inStoreApp } from "../../utils/storeApp";
import { deviceDetails } from "./userText";
import { SettingsList, SettingsRow } from "./SettingsList";

function ShortCodeDialog({ onClose }) {
  const navigate = useNavigate();
  const [shortCode, setShortCode] = useState("");
  const [error, setError] = useState(null);

  const find = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      const { id } = await fetchWrapper({ method: "POST", url: "devices/find", body: { shortCode } });
      navigate(`${routes.approve}#${id}`);
    } catch (findError) {
      setError(findError.message);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <form onSubmit={find} noValidate>
        <DialogTitle>Sign in another device</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <DialogContentText>
            On the other device, open the sign-in page and choose Sign in with another device. Then type the
            code under its QR code here.
          </DialogContentText>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField
            label="Code on the other device"
            placeholder="XXXX-XXXX"
            autoComplete="off"
            value={shortCode}
            onChange={(event) => setShortCode(event.target.value)}
            slotProps={{ inputLabel: { shrink: true }, htmlInput: { maxLength: 12, autoCapitalize: "characters" } }}
            autoFocus
            fullWidth
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="contained">
            Continue
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

export function DeviceSettings({ devices }) {
  const revalidator = useRevalidator();
  const [error, setError] = useState(null);
  const [entering, setEntering] = useState(false);

  const signOut = async (device) => {
    setError(null);
    try {
      await fetchWrapper({ method: "DELETE", url: `devices/${device.deviceID}` });
    } catch (signOutError) {
      setError(signOutError.message);
    }
    await revalidator.revalidate();
  };

  return (
    <>
      <Typography variant="h6" component="h3">
        Other devices
      </Typography>
      <Typography sx={{ color: "text.secondary" }}>
        To sign in somewhere new, choose Sign in with another device there, and scan its QR code with this
        device or type its code here.
      </Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {devices.length > 0 && (
        <SettingsList label="Other devices">
          {devices.map((device) => (
            <SettingsRow
              key={device.deviceID}
              primary={
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>
                  {device.label}
                  {device.current && <Chip size="small" color="primary" label="This device" />}
                </Box>
              }
              secondary={deviceDetails(device)}
            >
              {!device.current && (
                <Button color="error" aria-label={`Sign out ${device.label}`} onClick={() => signOut(device)}>
                  Sign out
                </Button>
              )}
            </SettingsRow>
          ))}
        </SettingsList>
      )}
      <Box>
        {inStoreApp() ? (
          <Button variant="outlined" startIcon={<Devices />} href={STORE_APP_PASSKEYS}>
            Sign in another device in your browser
          </Button>
        ) : (
          <Button variant="outlined" startIcon={<Devices />} onClick={() => setEntering(true)}>
            Sign in another device
          </Button>
        )}
      </Box>
      {entering && <ShortCodeDialog onClose={() => setEntering(false)} />}
    </>
  );
}
