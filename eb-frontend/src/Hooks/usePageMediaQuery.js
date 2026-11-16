// A theme breakpoint as the page sees it: the window's width minus the width
// the open assistant drawer takes beside it (0 when it is closed, so then it
// is the window's width and nothing differs from `useMediaQuery`).
//
// Use it instead of `useMediaQuery(theme.breakpoints.up("bg"))` wherever a
// page or its grid decides its layout: `usePageMediaQuery("up", "bg")`. Leave
// the app's chrome (top bar, left sidebar) and full-screen dialogs on the
// window's width. Responsive `sx` values stay window-based media queries.
import { useMediaQuery, useTheme } from "@mui/material";
import { useSyncExternalStore } from "react";
import {
  getAssistantDrawerWidth,
  subscribeAssistantDrawerWidth,
} from "../Assistant/assistantDrawerWidth";

// Material UI's `down` stops 0.05px below the breakpoint
export const pageBreakpointQuery = (direction, breakpointPx, drawerPx) =>
  direction === "down"
    ? `(max-width:${breakpointPx - 0.05 + drawerPx}px)`
    : `(min-width:${breakpointPx + drawerPx}px)`;

/** @param {"up" | "down"} direction @param {string} key a theme breakpoint */
export default function usePageMediaQuery(direction, key) {
  const theme = useTheme();
  const drawerPx = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );
  return useMediaQuery(
    pageBreakpointQuery(direction, theme.breakpoints.values[key], drawerPx),
  );
}
