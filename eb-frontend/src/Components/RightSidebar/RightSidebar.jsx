import AccountBalance from "./AccountBalance";
import CategoryBalance from "./CategoryBalance";
import { useLocation } from "react-router";
import { useTheme, List, Toolbar, Drawer } from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";
import {
  getAssistantDrawerWidth,
  subscribeAssistantDrawerWidth,
} from "../../Assistant/assistantDrawerWidth";
import { StateContext } from "../../Context";
import { use, useEffect, useSyncExternalStore } from "react";

const drawerWidth = 300;

export default function RightSidebar() {
  const theme = useTheme();
  let location = useLocation();
  const isBig = usePageMediaQuery("up", "bg");
  // The assistant drawer is fixed at the window edge: stay left of it
  const assistantWidth = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );

  const { rightSidebarOpen, setRightSidebarOpen } = use(StateContext);

  useEffect(() => {
    setRightSidebarOpen(isBig);
  }, [isBig, setRightSidebarOpen]);

  return (
    <Drawer
      variant={!isBig ? "temporary" : "persistent"}
      anchor="right"
      open={rightSidebarOpen}
      onClose={() => setRightSidebarOpen(false)}
      sx={{
        width: rightSidebarOpen ? drawerWidth : 0,
        flexShrink: 0,
        transition: theme.transitions.create("width", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.leavingScreen,
        }),
        [`& .MuiDrawer-paper`]: {
          width: drawerWidth,
          right: isBig ? assistantWidth : 0,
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
