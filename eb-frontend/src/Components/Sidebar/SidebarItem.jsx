// One line of the sidebar, its icon alone while the docked sidebar is closed
// (the name is then a tooltip): a page's link (SidebarLink.jsx) or a button.
import { ListItem, ListItemButton, ListItemIcon, ListItemText, Tooltip } from "@mui/material";

/**
 * @param {Object} props - Any others go to the button, e.g. `onClick` or `component`
 * @param {string} props.name
 * @param {React.ReactNode} props.icon
 * @param {boolean} props.sidebarOpen
 * @param {boolean} props.isSmall - A phone, where the sidebar is a drawer
 */
export default function SidebarItem({ name, icon, sidebarOpen, isSmall, ...buttonProps }) {
  return (
    <ListItem disablePadding sx={{ display: "block" }}>
      <Tooltip title={name} placement="right" disableHoverListener={sidebarOpen} arrow>
        <ListItemButton
          {...buttonProps}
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
            {icon}
          </ListItemIcon>
          <ListItemText primary={name} sx={{ opacity: isSmall || sidebarOpen ? 1 : 0 }} />
        </ListItemButton>
      </Tooltip>
    </ListItem>
  );
}
