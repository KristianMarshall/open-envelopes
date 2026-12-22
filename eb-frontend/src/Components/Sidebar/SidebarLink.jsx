import {
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Tooltip,
} from "@mui/material";
import { NavLink, useMatch, useResolvedPath } from "react-router";

// One sidebar entry: the list item's button is the link itself, so it is one
// Tab stop (NavLink also marks the current page with aria-current)
export default function SidebarLink({
  sidebarRoute,
  sidebarOpen,
  setSidebarOpen,
  isSmall,
}) {
  const { pathname } = useResolvedPath(sidebarRoute.path);
  // The Dashboard ("/") is current only on its own page, the others also on
  // their sub-pages (Settings' tabs)
  const isActive = !!useMatch({ path: pathname, end: pathname === "/" });

  return (
    <ListItem disablePadding sx={{ display: "block" }}>
      <Tooltip
        title={sidebarRoute.name}
        placement="right"
        disableHoverListener={sidebarOpen}
        arrow
      >
        <ListItemButton
          component={NavLink}
          nativeButton={false}
          to={sidebarRoute.path}
          // The getting-started tour points at it (tours.js): menu-settings
          data-tour={`menu-${sidebarRoute.name.toLowerCase().replaceAll(" ", "-")}`}
          onClick={() => {
            if (isSmall) setSidebarOpen(false);
          }}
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
  );
}
