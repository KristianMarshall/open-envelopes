// The getting-started button in the bottom-right corner (mounted once in
// MainLayout): shown while a step of the budget's setup is left, then while
// an optional next step is neither done nor skipped (the main layout loader's
// setupProgress and updates, gettingStartedSteps.js). From sm it reads
// "Getting started · 1 of 4", then "Optional steps · 1 of 5"; on a phone it's
// round, with the steps left as a badge. A click opens the checklist
// (GettingStarted.jsx) above it, growing out of the button, and closes it
// again. It stays open while the user moves between pages; on a phone, where
// it covers the page, following a link or moving to another page closes it.
// The button pulses when a step ticks off. It sits left of the assistant's
// drawer. On a phone, where pages scroll, it adds room at the end of the page
// (it's mounted after the page, in MainLayout's <main>), so a page scrolled
// to its end, a grid's paging included, clears it; wider pages whose table
// fills the window would scroll for it. It opens by itself the first time it
// shows for the user during setup, and when setup finishes while the page is
// open ("You're set up"); a budget already set up when the page loads only
// gets the button. "Hide this" hides it for the user, on every device (both
// flags are on the user row, gettingStartedFlags.js; Settings > Display
// brings it back).
// While the page runs as the installed app it records that once
// (installPrompt.js), which ticks off the install step.
import { Checklist } from "@mui/icons-material";
import {
  Badge,
  Box,
  Fab,
  Grow,
  Paper,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { keyframes } from "@mui/material/styles";
import { use, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useLocation, useRevalidator, useRouteLoaderData } from "react-router";
import {
  getAssistantDrawerWidth,
  subscribeAssistantDrawerWidth,
} from "../../Assistant/assistantDrawerWidth";
import { StateContext } from "../../Context";
import { routeIds } from "../../Routes/routes";
import GettingStarted from "./GettingStarted";
import { recordInstalled } from "./installPrompt";
import { startStepTour, useTourActive } from "./tour";
import {
  deviceFlag,
  isHidden,
  openedBefore as openedBeforeFor,
  saveFlags,
  takeDeviceFlags,
} from "./gettingStartedFlags";
import {
  gettingStartedSteps,
  opensByItself,
  showsGettingStarted,
} from "./gettingStartedSteps";

// A ring that spreads out from the button. Two copies, used in turn: a CSS
// animation plays again only when its name changes
const pulseFrames = `
  from { box-shadow: 0 0 0 0 rgba(46, 125, 50, 0.7); }
  to { box-shadow: 0 0 0 16px rgba(46, 125, 50, 0); }
`;
const pulseA = keyframes(pulseFrames);
const pulseB = keyframes(pulseFrames);

export default function GettingStartedFab() {
  const { setupProgress, updates, user } = useRouteLoaderData(routeIds.main) ?? {};
  const { setSnackbar } = use(StateContext);
  const { revalidate } = useRevalidator();
  const theme = useTheme();
  // Window width: it's chrome, like the top bar
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  // A tour (tour.js) shows the page: the button and checklist step aside,
  // and the focus comes back to the button when it ends
  const touring = useTourActive();
  const fabRef = useRef(null);
  const wasTouringRef = useRef(false);
  useEffect(() => {
    if (wasTouringRef.current && !touring) fabRef.current?.focus();
    wasTouringRef.current = touring;
  }, [touring]);
  const [shownPath, setShownPath] = useState(pathname);
  // The user's flags (gettingStartedFlags.js), and what this page did or
  // this device had (before v2.33.1) until the user row says so too
  const [hiddenHere, setHiddenHere] = useState(() => deviceFlag("userGettingStartedHidden"));
  const [openedHere, setOpenedHere] = useState(() => deviceFlag("userGettingStartedOpened"));
  if (hiddenHere && isHidden(user)) setHiddenHere(false);
  const hidden = hiddenHere || isHidden(user);
  const openedBefore = openedHere || openedBeforeFor(user);
  const assistantWidth = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );
  const { doneCount, nextDoneCount, phase, button } = gettingStartedSteps(
    setupProgress,
    updates,
  );
  // The steps done when the page loaded: a tick after it pulses the button
  const tickCount = doneCount + nextDoneCount;
  const [startCount] = useState(tickCount);
  // The phase last seen (none while the progress couldn't be read), so the
  // moment setup finishes on this page opens "You're set up"
  const knownPhase = setupProgress ? phase : null;
  const [seenPhase, setSeenPhase] = useState(knownPhase);
  const appInstalled = setupProgress ? Boolean(setupProgress.appInstalled) : null;

  // The first time it shows during setup (progress arrives with the first
  // load, or after registering), it opens by itself
  if (user && opensByItself(setupProgress, { hidden, openedBefore })) {
    setOpenedHere(true);
    setOpen(true);
  }
  // Setup has just finished here: it opens to say so, on a phone too. A
  // budget already set up when the page loaded only shows the button
  if (knownPhase !== seenPhase) {
    setSeenPhase(knownPhase);
    if (seenPhase === "setup" && knownPhase !== "setup" && knownPhase !== null && !hidden)
      setOpen(true);
  }
  // Another page: on a phone the checklist covers it, so it closes
  if (pathname !== shownPath) {
    setShownPath(pathname);
    if (isPhone) setOpen(false);
  }
  // Saved for the user, so it opens by itself once, not once per device
  const savesOpened = openedHere && user && !openedBeforeFor(user);
  useEffect(() => {
    if (savesOpened) saveFlags({ userGettingStartedOpened: true }).catch(console.warn);
  }, [savesOpened]);
  // A device that still has the flags from before v2.33.1 hands them over
  useEffect(() => {
    takeDeviceFlags(user)
      .then((saved) => saved && revalidate())
      .catch(console.warn);
    // Once per page load, with the first user row
    // eslint-disable-next-line react-hooks/exhaustive-deps -- see above
  }, [Boolean(user)]);
  // Running as the installed app ticks off the install step, for the whole
  // household; recordInstalled sends it once per page load
  useEffect(() => {
    if (appInstalled !== false) return;
    if (!window.matchMedia("(display-mode: standalone)").matches) return;
    recordInstalled().then(() => revalidate());
  }, [appInstalled, revalidate]);

  if (touring || !showsGettingStarted(setupProgress, { hidden, open, updates })) return null;
  const progressText = `${button.done} of ${button.total}`;
  const stepsLeft = button.total - button.done;

  return (
    <>
      {/* On a phone: the button's height and gap, less the page's own
          bottom padding */}
      <Box sx={{ height: 56, display: { sm: "none" } }} />
      <Box
        sx={{
          position: "fixed",
          // In pixels: positions don't take spacing units
          bottom: { xs: 16, sm: 24 },
          // Left of the assistant's drawer, which is at the window's edge
          right: { xs: 16, sm: 24 + assistantWidth },
          // Over the page and the panels docked beside it; the drawers that
          // open over the page and dialogs come later in the page, so they
          // cover it
          zIndex: theme.zIndex.drawer,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          gap: 1.5,
          // The box is as wide as the checklist; only its contents take clicks
          pointerEvents: "none",
          "& > *": { pointerEvents: "auto" },
        }}
      >
        <Grow
          in={open}
          style={{ transformOrigin: "bottom right" }}
          unmountOnExit
        >
          <Paper
            elevation={8}
            sx={{
              width: 360,
              maxWidth: "calc(100vw - 32px)",
              // Below the top bar, above the button
              maxHeight: {
                xs: "calc(100dvh - 160px)",
                sm: "calc(100dvh - 176px)",
              },
              overflowY: "auto",
              border: 1,
              borderColor: "divider",
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
          >
            <GettingStarted
              progress={setupProgress}
              updates={updates}
              // The page a starter set opens says what to do next too
              onAdded={(text) =>
                setSnackbar({ severity: "success", children: text })
              }
              // Also for a link to the page already open, which moves nowhere
              onFollow={() => {
                if (isPhone) setOpen(false);
              }}
              onClose={() => setOpen(false)}
              onShowMe={(stepId) => {
                setOpen(false);
                startStepTour(stepId);
              }}
              onHide={() => {
                setHiddenHere(true);
                setOpen(false);
                saveFlags({ userGettingStartedHidden: true })
                  .then(() => revalidate())
                  .catch((error) => {
                    setHiddenHere(false);
                    setSnackbar({ severity: "error", children: error.message });
                  });
              }}
            />
          </Paper>
        </Grow>
        <Fab
          ref={fabRef}
          color="primary"
          variant={isPhone ? "circular" : "extended"}
          aria-label={`${button.label}, ${progressText} done`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          sx={{
            flexShrink: 0,
            gap: 1,
            animation:
              tickCount !== startCount
                ? `${tickCount % 2 ? pulseA : pulseB} 1.2s ease-out 2`
                : "none",
          }}
        >
          <Badge
            color="warning"
            badgeContent={stepsLeft}
            invisible={!isPhone || stepsLeft === 0}
            // The badge says the count; the button's name says it already
            slotProps={{ badge: { "aria-hidden": true } }}
          >
            <Checklist />
          </Badge>
          {!isPhone && `${button.label} · ${progressText}`}
        </Fab>
      </Box>
    </>
  );
}
