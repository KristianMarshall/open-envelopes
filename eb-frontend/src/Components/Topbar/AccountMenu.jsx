import { Logout, PersonAdd, Settings } from "@mui/icons-material";
import { Menu, MenuItem, ListItemIcon } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { fetchWrapper } from "../../utils/api";
import Register from "../../Pages/Login/attestation-register";

export default function AccountMenu({ anchorEl, setAnchorEl }) {
  const navigate = useNavigate();

  const handleClose = () => {
    setAnchorEl(null);
  };

  const logout = () => {
    handleClose();
    fetchWrapper({ url: "logout" });
    navigate("/login");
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
