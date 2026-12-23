// A theme breakpoint as the page sees it: by the width of the page's own area
// (MainLayout's <main>, between the left sidebar and the assistant's drawer)
// instead of the window's, so opening or widening either moves the Accounts
// panel above the page and switches grids to list view, as narrowing the
// window does. MainLayout calls `observePageWidth(main)`; until it has
// measured, the window's width decides.
//
// Use it instead of `useMediaQuery(theme.breakpoints.up("bg"))` wherever a
// page or its grid decides its layout: `usePageMediaQuery("up", "bg")`. Leave
// the app's chrome (top bar, left sidebar) and full-screen dialogs on the
// window's width. Responsive `sx` values stay window-based media queries.
import { useMediaQuery, useTheme } from "@mui/material";
import { useSyncExternalStore } from "react";

let pageWidth = null;
const listeners = new Set();

const setPageWidth = (width) => {
  if (width === pageWidth) return;
  pageWidth = width;
  listeners.forEach((listener) => listener());
};

/** Measures `element` (padding included) until the returned cleanup runs */
export const observePageWidth = (element) => {
  const observer = new ResizeObserver(([entry]) =>
    setPageWidth(Math.round(entry.borderBoxSize[0].inlineSize)),
  );
  observer.observe(element);
  return () => {
    observer.disconnect();
    setPageWidth(null);
  };
};

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The page's width as last measured, null before MainLayout has measured it */
export const getPageWidth = () => pageWidth;

// Material UI's `down` is below the breakpoint, `up` from it
export const pageMatches = (direction, breakpointPx, width) =>
  direction === "down" ? width < breakpointPx : width >= breakpointPx;

/** @param {"up" | "down"} direction @param {string} key a theme breakpoint */
export default function usePageMediaQuery(direction, key) {
  const theme = useTheme();
  const windowMatches = useMediaQuery(theme.breakpoints[direction](key));
  const breakpointPx = theme.breakpoints.values[key];
  // A boolean snapshot: a component re-renders only when the answer changes,
  // not with every pixel of a drag
  return useSyncExternalStore(subscribe, () =>
    pageWidth === null
      ? windowMatches
      : pageMatches(direction, breakpointPx, pageWidth),
  );
}
