import {
  Brightness4,
  Brightness7,
  Key,
  Logout,
  Settings,
  SwapHoriz,
  Visibility,
  VisibilityOff,
} from "@mui/icons-material";
import {
  Menu,
  MenuItem,
  ListItemIcon,
  useColorScheme,
  useMediaQuery,
} from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import { use } from "react";
import { Link } from "react-router";
import { routes } from "../../Routes/routes";
import { StateContext } from "../../Context";
import { PRIVACY_IN_MENU, setPrivate, usePrivacyMode } from "../../Privacy/privacyMode";
import { isDemo } from "../../SampleBudget/sampleMode";
import { STORE_APP_BUDGETS, inStoreApp } from "../../utils/storeApp";

export default function AccountMenu({ anchorEl, setAnchorEl }) {
  const { setLoginOpen, setSnackbar } = use(StateContext);
  // Saved by Material UI (also chosen in Settings > Display)
  const { mode, systemMode, setMode } = useColorScheme();
  const darkMode = (mode === "system" ? systemMode : mode) === "dark";
  // The top bar's eye button, on a window too narrow for it
  const privacyInMenu = useMediaQuery(PRIVACY_IN_MENU);
  const amountsHidden = usePrivacyMode();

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

  return (
    <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={handleClose}>
      {/* Nobody signs in to the public demo */}
      {!isDemo && (
        <MenuItem
          component={Link}
          nativeButton={false}
          to={`/${routes.settings}/users`}
          onClick={handleClose}
        >
          <ListItemIcon>
            <Key fontSize="small" />
          </ListItemIcon>
          Your passkeys
        </MenuItem>
      )}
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
      {privacyInMenu && (
        <MenuItem
          onClick={() => {
            handleClose();
            setPrivate(!amountsHidden);
          }}
        >
          <ListItemIcon>
            {amountsHidden ? (
              <VisibilityOff fontSize="small" />
            ) : (
              <Visibility fontSize="small" />
            )}
          </ListItemIcon>
          {amountsHidden ? "Show amounts" : "Hide amounts"}
        </MenuItem>
      )}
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
      {inStoreApp() && (
        <MenuItem component="a" nativeButton={false} href={STORE_APP_BUDGETS} onClick={handleClose}>
          <ListItemIcon>
            <SwapHoriz fontSize="small" />
          </ListItemIcon>
          Switch budget
        </MenuItem>
      )}
      {!isDemo && (
        <MenuItem onClick={logout}>
          <ListItemIcon>
            <Logout fontSize="small" />
          </ListItemIcon>
          Logout
        </MenuItem>
      )}
    </Menu>
  );
}
