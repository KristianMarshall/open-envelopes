import AccountBalance from "./AccountBalance";
import CategoryBalance from "./CategoryBalance";
import { useLocation } from "react-router-dom";
import { useMediaQuery, useTheme, List, Toolbar, Drawer } from "@mui/material";

const drawerWidth = 300;

export default function Sidebar({ isOpen, setIsOpen }) {
  const theme = useTheme();
  let location = useLocation();

  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));

  return (
    <Drawer
      variant={isSmall ? "temporary" : "permanent"}
      anchor="right"
      open={isOpen}
      isSmall={isSmall}
      onClose={() => setIsOpen(false)}
      sx={{
        width: drawerWidth,
        flexShrink: 0,
        zIndex: 1075,
        [`& .MuiDrawer-paper`]: { width: drawerWidth, boxSizing: "border-box" },
      }}
    >
      <Toolbar />
      <List dense>
        <AccountBalance />

        {location.pathname !== "/" && <CategoryBalance />}
      </List>
    </Drawer>
  );
}
