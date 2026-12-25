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
import { CORNER_BUTTON_ROOM } from "../GettingStarted/cornerButtonRoom";
import { use, useEffect, useState, useSyncExternalStore } from "react";

const drawerWidth = 300;

export default function RightSidebar() {
  const theme = useTheme();
  let location = useLocation();
  const isBig = usePageMediaQuery("up", "bg");
  // The assistant drawer is fixed at the window edge: stay left of it, also
  // as the temporary drawer the top bar opens
  const assistantWidth = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );

  const { rightSidebarOpen, setRightSidebarOpen } = use(StateContext);

  // Open beside the page from the bg breakpoint, closed below it. On the
  // render that crosses it, or the first one of a page with the open state
  // left from a wider page, the open state is still the old one, and the
  // temporary (modal) drawer must not open then (after a drag of the
  // assistant's drawer its closing never finished, leaving the app hidden):
  // only the top bar's button opens it, once the state is synced
  const [syncedFor, setSyncedFor] = useState(isBig ? true : null);
  useEffect(() => {
    setRightSidebarOpen(isBig);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set together with the open state above, which lives in MainLayout
    setSyncedFor(isBig);
  }, [isBig, setRightSidebarOpen]);
  const open = rightSidebarOpen && syncedFor === isBig;

  return (
    <Drawer
      variant={!isBig ? "temporary" : "persistent"}
      anchor="right"
      open={open}
      onClose={() => setRightSidebarOpen(false)}
      sx={{
        width: open ? drawerWidth : 0,
        flexShrink: 0,
        transition: theme.transitions.create("width", {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.leavingScreen,
        }),
        [`& .MuiDrawer-paper`]: {
          width: drawerWidth,
          right: assistantWidth,
          boxSizing: "border-box",
        },
      }}
    >
      {/* Room for the top bar when it opens over the page; docked, it starts
          below the top bar (Theme/MainTheme.js) */}
      {!isBig && <Toolbar />}
      <List dense sx={{ pb: isBig ? CORNER_BUTTON_ROOM : undefined }}>
        {isBig && <AccountBalance />}
        {location.pathname !== "/" && <CategoryBalance />}
      </List>
    </Drawer>
  );
}
