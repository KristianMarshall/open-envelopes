import AccountBalance from "./AccountBalance";
import CategoryBalance from "./CategoryBalance";
import { useLocation } from "react-router-dom";
import { useMediaQuery, useTheme, List, Toolbar, Drawer } from "@mui/material";
import { useEffect } from "react";
import {
  setRightSidebarOpen,
  fetchRightSidebar,
} from "../../Actions/RightSidebar.actions";
import useProvidedState from "../../Hooks/useProvidedState";

const drawerWidth = 300;

export default function RightSidebar() {
  const theme = useTheme();
  let location = useLocation();
  const isBig = useMediaQuery(theme.breakpoints.up("bg"));

  const { dispatch, rightSidebar } = useProvidedState();

  useEffect(() => {
    if (rightSidebar.fetching === undefined) fetchRightSidebar()(dispatch);
  }, []);

  useEffect(() => {
    setRightSidebarOpen(isBig)(dispatch);
  }, [dispatch, isBig]);

  return (
    <Drawer
      variant={!isBig ? "temporary" : "persistent"}
      anchor="right"
      open={rightSidebar.open}
      onClose={() => setRightSidebarOpen(false)(dispatch)}
      sx={{
        width: rightSidebar.open ? drawerWidth : 0,
        flexShrink: 0,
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
        {isBig && <AccountBalance />}
        {location.pathname !== "/" && <CategoryBalance />}
      </List>
    </Drawer>
  );
}
