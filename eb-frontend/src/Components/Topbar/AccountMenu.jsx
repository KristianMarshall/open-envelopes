import {
  Brightness4,
  Brightness7,
  Logout,
  PersonAdd,
  Settings,
} from "@mui/icons-material";
import { Menu, MenuItem, ListItemIcon, useColorScheme } from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import { createPasskey } from "../../Pages/Login/passkeyCeremonies";
import { passkeyErrorText } from "../../Pages/Login/passkeyErrorText";
import { use } from "react";
import { Link } from "react-router";
import { routes } from "../../Routes/routes";
import { StateContext } from "../../Context";

export default function AccountMenu({ anchorEl, setAnchorEl }) {
  const { setLoginOpen, setSnackbar } = use(StateContext);
  // Saved by Material UI (also chosen in Settings > Display)
  const { mode, systemMode, setMode } = useColorScheme();
  const darkMode = (mode === "system" ? systemMode : mode) === "dark";

  const handleClose = () => {
    setAnchorEl(null);
  };

  const logout = async () => {
    handleClose();
    try {
      // Wait for the session to end so signing in again can't race it
      await fetchWrapper({ method: "POST", url: "logout" });
      setLoginOpen(true);
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    }
  };

  const registerPasskey = async () => {
    handleClose();
    try {
      await createPasskey("passkeys");
      setSnackbar({ severity: "success", children: "Passkey registered" });
    } catch (error) {
      const message = passkeyErrorText(error);
      if (message) setSnackbar({ severity: "error", children: message });
    }
  };

  return (
    <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
      <MenuItem onClick={registerPasskey}>
        <ListItemIcon>
          <PersonAdd fontSize="small" />
        </ListItemIcon>
        Register Passkey
      </MenuItem>
      <MenuItem
        onClick={() => {
          handleClose();
          setMode(darkMode ? "light" : "dark");
        }}
      >
        <ListItemIcon>
          {!darkMode ? (
            <Brightness4 fontSize="small" />
          ) : (
            <Brightness7 fontSize="small" />
          )}
        </ListItemIcon>
        {`Toggle ${darkMode ? "Light" : "Dark"} Mode`}
      </MenuItem>
      <MenuItem
        component={Link}
        nativeButton={false}
        to={`/${routes.settings}`}
        onClick={handleClose}
      >
        <ListItemIcon>
          <Settings fontSize="small" />
        </ListItemIcon>
        Settings
      </MenuItem>
      <MenuItem onClick={logout}>
        <ListItemIcon>
          <Logout fontSize="small" />
        </ListItemIcon>
        Logout
      </MenuItem>
    </Menu>
  );
}
