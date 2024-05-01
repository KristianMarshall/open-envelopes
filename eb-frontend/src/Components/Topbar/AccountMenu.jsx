import {
  Brightness4,
  Brightness7,
  Logout,
  PersonAdd,
  Settings,
} from "@mui/icons-material";
import { Menu, MenuItem, ListItemIcon } from "@mui/material";
import { fetchWrapper } from "../../utils/api";
import Register from "../../Pages/Login/attestation-register";
import { useContext } from "react";
import StateContext from "../../Context/StateContext";

export default function AccountMenu({ anchorEl, setAnchorEl }) {
  const { setLoginOpen, theme } = useContext(StateContext);

  const handleClose = () => {
    setAnchorEl(null);
  };

  const logout = () => {
    handleClose();
    fetchWrapper({ url: "logout" });
    setLoginOpen(true);
  };

  const registerPasskey = () => {
    handleClose();
    const register = new Register();
    register.init();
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
          theme.setDarkMode(!theme.darkMode);
        }}
      >
        <ListItemIcon>
          {!theme.darkMode ? (
            <Brightness4 fontSize="small" />
          ) : (
            <Brightness7 fontSize="small" />
          )}
        </ListItemIcon>
        {`Toggle ${theme.darkMode ? "Light" : "Dark"} Mode`}
      </MenuItem>
      <MenuItem onClick={handleClose}>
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
