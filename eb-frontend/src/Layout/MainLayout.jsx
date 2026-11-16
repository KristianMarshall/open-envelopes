import { Outlet, useLoaderData, useRevalidator } from "react-router";
import {
  Box,
  CssBaseline,
  createTheme,
  ThemeProvider,
  Toolbar,
  useMediaQuery,
  Snackbar,
  Alert,
} from "@mui/material";
import { AdapterLuxon, LocalizationProvider } from "#mui-x/datePickers";
import TopBar from "../Components/Topbar/Topbar";
import Sidebar from "../Components/Sidebar/Sidebar";
import { useEffect, useMemo, useRef, useState } from "react";
import { Container } from "@mui/system";
import { StateContext } from "../Context";
import mainTheme from "../Theme/MainTheme";
import { Login } from "../Pages/Login";
import { fetchWrapper, setSignedOutHandler } from "../utils/api";
import { tabId } from "../utils/tabId";
import useGridDensity from "../Hooks/useGridDensity";
import AssistantHost from "../Assistant/AssistantHost";
import { observePageWidth } from "../Hooks/usePageMediaQuery";
import { clear as clearUndo, dropStale } from "../Undo/undoStack";

const baseUrl = import.meta.env.VITE_APP_BACKEND_URL || window.location.origin;
const port = import.meta.env.VITE_APP_BACKEND_PORT;

// How long after the last SSE event the loaders are refreshed (ms)
const SSE_REVALIDATE_DELAY = 200;

//TODO: add titles like this https://stackoverflow.com/questions/70655186/is-it-possible-to-use-multiple-outlets-in-a-component-in-react-router-v6

export default function MainLayout() {
  const revalidator = useRevalidator();
  // The event stream outlives navigations, and the revalidator changes on
  // each one; reconnecting to follow it would drop events
  const revalidatorRef = useRef(revalidator);
  useEffect(() => {
    revalidatorRef.current = revalidator;
  });
  let eventCallbacksRef = useRef([]);
  // Pages decide their layout by this area's width (usePageMediaQuery)
  const mainRef = useRef(null);
  useEffect(() => observePageWidth(mainRef.current), []);

  const { userError, assistantEnabled } = useLoaderData();
  const prefersDarkMode = useMediaQuery("(prefers-color-scheme: dark)");
  const [darkMode, setDarkMode] = useState(prefersDarkMode);
  const [snackbar, setSnackbar] = useState(null);
  const [loginOpen, setLoginOpen] = useState(userError ? true : false);
  const [density, setDensity] = useGridDensity();
  const [assistantOpen, setAssistantOpen] = useState(false);

  const theme = useMemo(
    () =>
      createTheme({
        palette: {
          mode: darkMode ? "dark" : "light",
        },
        ...mainTheme,
      }),
    [darkMode]
  );
  const isLarger = useMediaQuery(theme.breakpoints.up("lg"));
  const [sidebarOpen, setSidebarOpen] = useState(isLarger);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(isLarger);

  // Follow the breakpoint: reset when it is crossed, otherwise the user's toggle wins
  const [prevIsLarger, setPrevIsLarger] = useState(isLarger);
  if (prevIsLarger !== isLarger) {
    setPrevIsLarger(isLarger);
    setSidebarOpen(isLarger);
  }

  // Any 401 from the API (fetchWrapper, so loaders too) means the session
  // expired: show the sign-in dialog, which also closes the stream. Signing in
  // revalidates the page the user was on.
  useEffect(() => setSignedOutHandler(() => setLoginOpen(true)), []);

  // The server refuses the stream while signed out, and EventSource doesn't
  // retry refused connections, so open it only while signed in. The login
  // dialog is open exactly while signed out (on load or after logging out),
  // so logging out closes the stream and signing in opens one for the new
  // session.
  const signedIn = !userError && !loginOpen;
  // The undo history belongs to the session: signing out empties it
  useEffect(() => {
    if (!signedIn) clearUndo();
  }, [signedIn]);
  useEffect(() => {
    if (!signedIn) return;

    const _url = new URL("/api/events", baseUrl);
    _url.searchParams.set("tabId", tabId);

    if (port) {
      _url.port = port;
    }

    const eventSource = new EventSource(_url.toString(), {
      withCredentials: true,
    });

    // Grids apply each event at once; the loaders (balances, lookups) are
    // refreshed once per burst. A fill or paste in another tab sends an event
    // per row, and each revalidation re-runs every loader of the page
    let revalidateTimer;
    // Events may have been missed while the stream was down, so the undo
    // history can no longer be trusted after a reconnect
    let hasOpened = false;
    eventSource.onopen = () => {
      if (hasOpened) clearUndo();
      hasOpened = true;
    };
    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      // Another tab changed this row: steps that touch it are stale. This
      // tab's own assistant made a change for the user, whose step stays
      if (data.source !== `assistant:${tabId}`) dropStale(data);
      //For every event, call all the callbacks with the events data
      eventCallbacksRef.current.forEach((callback) => callback(data));
      clearTimeout(revalidateTimer);
      revalidateTimer = setTimeout(
        () => revalidatorRef.current.revalidate(),
        SSE_REVALIDATE_DELAY,
      );
    };

    eventSource.onerror = (event) => {
      // EventSource can't see the status. A closed stream was refused, most
      // likely because the session expired, so ask the API: its 401 opens the
      // sign-in dialog.
      if (eventSource.readyState === EventSource.CLOSED) {
        // Still signed in: the stream failed for another reason, so report it
        fetchWrapper({ url: "user" }).then(
          () => console.error("EventSource failed:", event),
          () => {},
        );
        return;
      }
      console.error("EventSource failed:", event);
    };

    return () => {
      clearTimeout(revalidateTimer);
      eventSource.close();
    };
  }, [signedIn]);

  return (
    <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="en-gb">
      <ThemeProvider theme={theme}>
        <StateContext
          value={{
            rightSidebarOpen,
            setRightSidebarOpen,
            setSnackbar,
            setLoginOpen,
            assistantEnabled,
            assistantOpen,
            setAssistantOpen,
            density,
            setDensity,
            eventCallbacks: eventCallbacksRef,
          }}
        >
          <CssBaseline />
          <Box sx={{ display: "flex", width: "100%" }}>
            <TopBar
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
              darkMode={darkMode}
              setDarkMode={setDarkMode}
            />
            <Sidebar
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
            />
            <Box
              component="main"
              ref={mainRef}
              sx={{ flexGrow: 1, px: { xs: 2, sm: 3 }, overflow: "auto" }}
            >
              <Container maxWidth="xl" disableGutters>
                <Toolbar />
                {/* A gap under the top bar on phones, where the content would otherwise touch it */}
                <Box sx={{ pt: { xs: 1, sm: 0 } }}>
                  <Outlet />
                </Box>
              </Container>
            </Box>
            {assistantEnabled && <AssistantHost />}
          </Box>
          {!!snackbar && (
            <Snackbar
              open
              anchorOrigin={{ vertical: "top", horizontal: "center" }}
              onClose={() => setSnackbar(null)}
              autoHideDuration={6000}
              // Below the top bar (the toolbar is 56px, 64px from sm), so its
              // Undo and Redo stay usable while a message is shown; the box
              // spans the page's width on phones, so only the alert takes clicks
              sx={{ pointerEvents: "none", top: { xs: 64, sm: 72 } }}
            >
              <Alert
                {...snackbar}
                sx={{ pointerEvents: "auto" }}
                onClose={() => setSnackbar(null)}
              />
            </Snackbar>
          )}
          <Login open={loginOpen} setOpen={setLoginOpen} />
        </StateContext>
      </ThemeProvider>
    </LocalizationProvider>
  );
}
