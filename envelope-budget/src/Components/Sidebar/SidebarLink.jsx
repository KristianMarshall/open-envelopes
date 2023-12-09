import {
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
} from "@mui/material";
import { NavLink } from "react-router-dom";

export default function SidebarLink({
  sidebarRoute,
  sidebarOpen,
  setSidebarOpen,
  isSmall,
}) {
  return (
    <NavLink
      to={sidebarRoute.path}
      onClick={() => {
        if (isSmall) setSidebarOpen(false);
      }}
      style={{
        textDecoration: "none",
        color: "inherit",
      }}
    >
      {({ isActive }) => (
        <ListItem disablePadding sx={{ display: "block" }}>
          <Tooltip
            title={sidebarRoute.name}
            placement="right"
            disableHoverListener={sidebarOpen}
            arrow
          >
            <ListItemButton
              selected={isActive}
              sx={{
                minHeight: 48,
                justifyContent: isSmall || sidebarOpen ? "initial" : "center",
                px: 2.5,
              }}
            >
              <ListItemIcon
                sx={{
                  minWidth: 0,
                  mr: isSmall || sidebarOpen ? 3 : "auto",
                  justifyContent: "center",
                }}
              >
                {sidebarRoute.icon}
              </ListItemIcon>
              <ListItemText
                primary={sidebarRoute.name}
                sx={{ opacity: isSmall || sidebarOpen ? 1 : 0 }}
              />
            </ListItemButton>
          </Tooltip>
        </ListItem>
      )}
    </NavLink>
  );
}
