// The getting-started button in the bottom-right corner (mounted once in
// MainLayout): shown while a step of the budget's setup is left, then while
// an optional next step is neither done nor skipped (the main layout loader's
// setupProgress and updates, gettingStartedSteps.js). From sm it reads
// "Getting started · 1 of 5", then "Optional steps · 1 of 5"; on a phone it's
// round, with the steps left as a badge. A click opens the checklist
// (GettingStarted.jsx) above it, growing out of the button, and closes it
// again. It stays open while the user moves between pages; on a phone, where
// it covers the page, moving to another page closes it. A step in the
// checklist starts its tour, which closes the checklist and puts the tour's
// own button (TourPanel.jsx) in its place until it ends (tour.js), paused or
// not; when the tour ends, however it ended, the checklist opens again with
// the next step open. Leaving the sample budget opens it too.
// The button pulses when a step ticks off. It sits left of the assistant's
// drawer. On a phone, where pages scroll, it adds room at the end of the page
// (it's mounted after the page, in MainLayout's <main>), so a page scrolled
// to its end, a grid's paging included, clears it; wider pages whose table
// fills the window would scroll for it. The first time it would show for a
// user, the welcome (WelcomeDialog.jsx) comes first; its answer starts the
// look around the sample budget (tour.js), opens the checklist or hides it.
// The checklist also opens when setup finishes while
// the page is open ("You're set up"). A budget already set up when the page
// loads only gets the button. "Hide this" hides it for the user, on every
// device (the flags are on the user row, gettingStartedFlags.js; Settings >
// Display brings it back).
// While the page runs as the installed app it records that once
// (installPrompt.js), which ticks off the install step.
import { Checklist } from "@mui/icons-material";
import {
  Badge,
  Box,
  Fab,
  GlobalStyles,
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
import { checklistAfterLeaving } from "../../SampleBudget/sampleMode";
import GettingStarted from "./GettingStarted";
import WelcomeDialog from "./WelcomeDialog";
import { cornerButtonShown } from "./cornerButtonRoom";
import { recordInstalled } from "./installPrompt";
import { startStepTour, useTour } from "./tour";
import {
  deviceFlag,
  isHidden,
  isWelcomed,
  saveFlags,
  takeDeviceFlags,
} from "./gettingStartedFlags";
import { gettingStartedSteps, showsGettingStarted } from "./gettingStartedSteps";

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
  const { assistantEnabled, setAssistantOpen, setSnackbar } = use(StateContext);
  const { revalidate } = useRevalidator();
  const theme = useTheme();
  // Window width: it's chrome, like the top bar
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const { pathname } = useLocation();
  // Open, growing out of the button, when the page has just left the
  // sample budget (its banner's Leave, a demo's Maybe later)
  const [open, setOpen] = useState(checklistAfterLeaving);
  // A tour (tour.js) shows the page, running or paused: the button and
  // checklist step aside for the tour's button. When it ends, however it
  // ended, the focus comes back to the button and the checklist opens again,
  // with the next step open
  const touring = useTour() !== null;
  const fabRef = useRef(null);
  const wasTouringRef = useRef(false);
  useEffect(() => {
    if (wasTouringRef.current && !touring) fabRef.current?.focus();
    wasTouringRef.current = touring;
  }, [touring]);
  const [wasTouring, setWasTouring] = useState(touring);
  if (touring !== wasTouring) {
    setWasTouring(touring);
    if (wasTouring) setOpen(true);
  }
  const [shownPath, setShownPath] = useState(pathname);
  // The user's flags (gettingStartedFlags.js), and what this page did or
  // this device had (before v2.33.1) until the user row says so too
  const [hiddenHere, setHiddenHere] = useState(() => deviceFlag("userGettingStartedHidden"));
  const [welcomedHere, setWelcomedHere] = useState(false);
  if (hiddenHere && isHidden(user)) setHiddenHere(false);
  const hidden = hiddenHere || isHidden(user);
  const welcomed = welcomedHere || isWelcomed(user);
  const assistantWidth = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );
  const { doneCount, nextDoneCount, phase, button } = gettingStartedSteps(
    setupProgress,
    updates,
    user,
    assistantEnabled,
  );
  // The steps done when the page loaded: a tick after it pulses the button
  const tickCount = doneCount + nextDoneCount;
  const [startCount] = useState(tickCount);
  // The phase last seen (none while the progress couldn't be read), so the
  // moment setup finishes on this page opens "You're set up"
  const knownPhase = setupProgress ? phase : null;
  const [seenPhase, setSeenPhase] = useState(knownPhase);
  const appInstalled = setupProgress ? Boolean(setupProgress.appInstalled) : null;

  // The first time the checklist would show for the user, the welcome asks
  // first (the user row and the progress arrive with the first load, or
  // after registering)
  const welcoming = Boolean(user) && Boolean(setupProgress) && !welcomed && !hidden && phase !== "finished";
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

  if (touring || !showsGettingStarted(setupProgress, { hidden, open, updates, user, assistantEnabled })) return null;

  // The welcome's answer, saved for the user (with the checklist hidden for
  // "Nah"); a failed save is said in the snackbar and the welcome comes back.
  // Says whether it was saved
  function answerWelcome(flags = {}) {
    setWelcomedHere(true);
    return saveFlags({ userWelcomed: true, ...flags })
      .then(() => {
        revalidate();
        return true;
      })
      .catch((error) => {
        setWelcomedHere(false);
        setHiddenHere(false);
        setSnackbar({ severity: "error", children: error.message });
        return false;
      });
  }
  const progressText = `${button.done} of ${button.total}`;
  const stepsLeft = button.total - button.done;

  return (
    <>
      <WelcomeDialog
        open={welcoming}
        // Someone invited into a budget that's already set up has nothing to set up
        budgetIsSetUp={phase !== "setup"}
        // A walk around the sample budget (tours.js `around`): the page
        // reloads into it, so only once the answer is saved
        onShowMeAround={() =>
          answerWelcome().then(
            (saved) => saved && startStepTour("around", { assistantEnabled, updates, onSaved: revalidate }),
          )
        }
        onSetUp={() => {
          answerWelcome();
          setOpen(true);
        }}
        onNah={() => {
          setHiddenHere(true);
          answerWelcome({ userGettingStartedHidden: true });
          setSnackbar({
            severity: "info",
            children: "Okay, the checklist is hidden. You can bring it back in Settings › Display and updates.",
          });
        }}
      />
      {/* On a phone: the button's height and gap, less the page's own
          bottom padding. The docked panels leave room themselves */}
      <GlobalStyles styles={cornerButtonShown} />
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
              user={user}
              // The page a starter set opens says what to do next too
              onAdded={(text) =>
                setSnackbar({ severity: "success", children: text })
              }
              onClose={() => setOpen(false)}
              onShowMe={(stepId) => {
                setOpen(false);
                // Its first stop has the user open it
                if (stepId === "assistant") setAssistantOpen(false);
                startStepTour(stepId, { assistantEnabled, updates, onSaved: revalidate });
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
