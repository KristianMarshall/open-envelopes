import { Outlet, useLoaderData, useMatches, useRevalidator } from "react-router";
import {
  Box,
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
import appTheme, { makeAppTheme } from "../Theme/MainTheme";
import {
  choicesFromUser,
  choicesToBody,
  readChoicesCopy,
  saveChoicesCopy,
} from "../Theme/themeChoices";
import { Login } from "../Pages/Login";
import { apiUrl, fetchWrapper, setSignedOutHandler } from "../utils/api";
import { STREAM_DOWN_NOTICE_AFTER, reconnectDelay } from "../utils/unreachable";
import StreamDownNotice from "../Components/ServerUnreachable/StreamDownNotice";
import { tabId } from "../utils/tabId";
import useGridDensity from "../Hooks/useGridDensity";
import useReportTimeZone from "../Hooks/useReportTimeZone";
import AssistantHost from "../Assistant/AssistantHost";
import AppUpdateSnackbar from "../Components/AppUpdateSnackbar";
import GettingStartedFab from "../Components/GettingStarted/GettingStartedFab";
import TourStyles from "../Components/GettingStarted/TourStyles";
import DeviceCopiesCheck from "../Backups/DeviceCopiesCheck";
import usePageVisits from "../Hooks/usePageVisits";
import { observePageWidth } from "../Hooks/usePageMediaQuery";
import { clear as clearUndo, dropStale } from "../Undo/undoStack";
import { checkForNewVersion } from "../serviceWorker";
import AppCssBaseline from "../Theme/AppCssBaseline";
import { isSampleBudget } from "../SampleBudget/sampleMode";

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

  const { user, userError, assistantEnabled, updates } = useLoaderData();
  useReportTimeZone(updates);
  // A route with `handle: { fullWidth: true }` (Settings, whose list of
  // sections belongs beside the sidebar) isn't held to xl and centered
  const fullWidth = useMatches().some((match) => match.handle?.fullWidth);
  const [snackbar, setSnackbar] = useState(null);
  const [loginOpen, setLoginOpen] = useState(userError ? true : false);
  const [density, setDensity] = useGridDensity();
  const [assistantOpen, setAssistantOpen] = useState(false);

  const isLarger = useMediaQuery(appTheme.breakpoints.up("lg"));
  const [sidebarOpen, setSidebarOpen] = useState(isLarger);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(isLarger);

  // Follow the breakpoint: reset when it is crossed, otherwise the user's toggle wins
  const [prevIsLarger, setPrevIsLarger] = useState(isLarger);
  if (prevIsLarger !== isLarger) {
    setPrevIsLarger(isLarger);
    setSidebarOpen(isLarger);
  }

  // The user's colours (Theme/themeChoices.js): this browser's copy until the
  // loader's user row says otherwise, then the row's whenever it changes (a
  // save, another device, another user signing in). A save shows at once.
  const storedChoices = user?.[0] ? choicesFromUser(user[0]) : null;
  const storedKey = JSON.stringify(storedChoices);
  const [themeChoices, setThemeChoices] = useState(() => storedChoices ?? readChoicesCopy());
  const [prevStoredKey, setPrevStoredKey] = useState(storedKey);
  if (prevStoredKey !== storedKey) {
    setPrevStoredKey(storedKey);
    if (storedChoices) setThemeChoices(storedChoices);
  }
  useEffect(() => saveChoicesCopy(themeChoices), [themeChoices]);
  const theme = useMemo(() => makeAppTheme(themeChoices), [themeChoices]);

  const saveThemeChoices = async (choices) => {
    const previous = themeChoices;
    setThemeChoices(choices);
    try {
      await fetchWrapper({ method: "PATCH", url: "user/theme", body: choicesToBody(choices) });
      // The loader's user row has the colours too: read it again, so the
      // getting-started checklist ticks "Make it yours"
      revalidatorRef.current.revalidate();
    } catch (error) {
      setThemeChoices(previous);
      setSnackbar({ children: `Your colours weren't saved: ${error.message}`, severity: "error" });
    }
  };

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
  usePageVisits(signedIn);
  // The undo history belongs to the session: signing out empties it
  useEffect(() => {
    if (!signedIn) clearUndo();
  }, [signedIn]);
  // A stream the browser gave up on (a proxy's 502 while the backend
  // restarts) is opened again by bumping `streamAttempt`, after
  // reconnectDelay(failed tries in a row); while it has been down for
  // STREAM_DOWN_NOTICE_AFTER, `streamDown` shows a notice at the top of the
  // page (docs/features/server-unreachable.md, phase 3)
  const [streamAttempt, setStreamAttempt] = useState(0);
  const [streamDown, setStreamDown] = useState(false);
  const streamFailuresRef = useRef(0);
  // Set while the stream is down, so the next stream's opening counts as a reconnect
  const streamLostRef = useRef(false);
  const downTimerRef = useRef(null);
  useEffect(() => {
    if (signedIn) return;
    // Signed out: the stream is closed on purpose (the notice shows only
    // while signed in, and the next stream's opening clears it)
    clearTimeout(downTimerRef.current);
    downTimerRef.current = null;
    streamFailuresRef.current = 0;
    streamLostRef.current = false;
  }, [signedIn]);
  useEffect(() => {
    // The sample budget has no server to listen to
    if (!signedIn || isSampleBudget) return;

    const _url = new URL(apiUrl("events"));
    _url.searchParams.set("tabId", tabId);

    const eventSource = new EventSource(_url.toString(), {
      withCredentials: true,
    });

    // Grids apply each event at once; the loaders (balances, lookups) are
    // refreshed once per burst. A fill or paste in another tab sends an event
    // per row, and each revalidation re-runs every loader of the page
    let revalidateTimer;
    // Events may have been missed while the stream was down, so the undo
    // history can no longer be trusted after a reconnect. A reconnect is also
    // how an update shows (the server restarts), so look for a new version of
    // the app then: the snackbar offers it within seconds
    let hasOpened = false;
    let ended = false;
    let reconnectTimer;
    eventSource.onopen = () => {
      if (hasOpened || streamLostRef.current) {
        clearUndo();
        checkForNewVersion();
      }
      hasOpened = true;
      streamLostRef.current = false;
      streamFailuresRef.current = 0;
      clearTimeout(downTimerRef.current);
      downTimerRef.current = null;
      setStreamDown(false);
    };
    // The stream is down: say so if it stays down while the page is shown
    const lost = () => {
      streamLostRef.current = true;
      if (document.visibilityState === "hidden") return;
      downTimerRef.current ??= setTimeout(() => setStreamDown(true), STREAM_DOWN_NOTICE_AFTER);
    };
    const reconnect = () => {
      if (ended) return;
      reconnectTimer = setTimeout(
        () => setStreamAttempt((attempt) => attempt + 1),
        reconnectDelay(streamFailuresRef.current++),
      );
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
      lost();
      // EventSource can't see the status. A closed stream was refused: the
      // session expired, or a proxy answered while the backend is down
      // (EventSource gives up on any answer but 200, so it is opened again
      // here). Ask the API: its 401 opens the sign-in dialog.
      if (eventSource.readyState === EventSource.CLOSED) {
        fetchWrapper({ url: "user" }).then(
          () => {
            // Still signed in: the stream failed for another reason
            console.error("EventSource failed:", event);
            reconnect();
          },
          // A 401 has opened the sign-in dialog, which closes the stream;
          // anything else (no answer, a restore's 503) is tried again
          (error) => error?.status !== 401 && reconnect(),
        );
        return;
      }
      // The browser retries by itself (the server is off: no answer at all)
      if (navigator.onLine) console.error("EventSource failed:", event);
    };

    // A phone cuts the stream of an app in the background and stops its
    // timers, which then run out as it is shown again: the notice flashed on
    // every return. So the background doesn't count: the wait starts afresh
    // when the page is shown, and a lost stream is opened again at once
    const onVisibilityChange = () => {
      clearTimeout(downTimerRef.current);
      downTimerRef.current = null;
      setStreamDown(false);
      if (document.visibilityState === "hidden" || !streamLostRef.current) return;
      lost();
      streamFailuresRef.current = 0;
      setStreamAttempt((attempt) => attempt + 1);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      ended = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
      clearTimeout(revalidateTimer);
      clearTimeout(reconnectTimer);
      eventSource.close();
    };
  }, [signedIn, streamAttempt]);

  return (
    <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="en-gb">
      <ThemeProvider theme={theme} noSsr disableTransitionOnChange>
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
            themeChoices,
            saveThemeChoices,
            eventCallbacks: eventCallbacksRef,
          }}
        >
          <AppCssBaseline />
          <TourStyles />
          <Box sx={{ display: "flex", width: "100%" }}>
            <TopBar
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
            />
            <Sidebar
              sidebarOpen={sidebarOpen}
              setSidebarOpen={setSidebarOpen}
            />
            <Box
              component="main"
              ref={mainRef}
              // Clips what is wider than the page rather than scrolling it
              // (overflow: auto made <main> a scroll container that never
              // scrolled, as the document does, so nothing in a page could be
              // sticky); minWidth lets it shrink below its widest content
              sx={{ flexGrow: 1, minWidth: 0, px: { xs: 2, sm: 3 }, overflowX: "clip" }}
            >
              <Container maxWidth={fullWidth ? false : "xl"} disableGutters>
                <Toolbar />
                {/* Room under the top bar and at the end of the page, so the
                    content doesn't touch either edge */}
                <Box
                  sx={{
                    pt: { xs: 1, sm: 2 },
                    pb: { xs: 2, sm: 3 },
                  }}
                >
                  {streamDown && signedIn && <StreamDownNotice />}
                  <Outlet />
                </Box>
                {/* After the page, so it sits over its docked panels; the
                    sample budget has nothing to set up */}
                {!isSampleBudget && <GettingStartedFab />}
              </Container>
            </Box>
            {assistantEnabled && !isSampleBudget && <AssistantHost />}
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
          <AppUpdateSnackbar />
          {user?.[0] && !loginOpen && !isSampleBudget && <DeviceCopiesCheck />}
          <Login open={loginOpen} setOpen={setLoginOpen} />
        </StateContext>
      </ThemeProvider>
    </LocalizationProvider>
  );
}
