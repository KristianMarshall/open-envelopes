import AccountBalance from "./AccountBalance";
import CategoryBalance from "./CategoryBalance";
import { useLocation } from "react-router-dom";
import { useMediaQuery, useTheme, List, Toolbar, Drawer } from "@mui/material";
import RightSidebarContext from "./RightSidebarContext";
import { useContext } from "react";

const drawerWidth = 300;

export default function RightSidebar() {
  const theme = useTheme();
  let location = useLocation();
  const isBig = useMediaQuery(theme.breakpoints.up("bg"));

  const { rightSidebarOpen, setRightSidebarOpen } =
    useContext(RightSidebarContext);

  return (
    <Drawer
      variant={!isBig ? "temporary" : "persistent"}
      anchor="right"
      open={rightSidebarOpen}
      onClose={() => setRightSidebarOpen(false)}
      sx={{
        width: rightSidebarOpen ? drawerWidth : 0,
        flexShrink: 0,
        zIndex: 1075,
        transition: theme.transitions.create("width", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.leavingScreen,
        }),
        [`& .MuiDrawer-paper`]: {
          width: drawerWidth,
          boxSizing: "border-box",
        },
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
