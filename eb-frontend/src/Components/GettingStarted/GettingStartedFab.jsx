// The getting-started button in the bottom-right corner (mounted once in
// MainLayout): shown while a step of the budget's setup is left (the main
// layout loader's setupProgress). From sm it reads "Getting started · 1 of 4";
// on a phone it's round, with the steps left as a badge. A click opens the
// checklist (GettingStarted.jsx) above it, growing out of the button, and
// closes it again. It stays open while the user moves between pages; on a
// phone, where it covers the page, following a link or moving to another
// page closes it. The button pulses when a step ticks off. It sits left of
// the assistant's drawer. On a phone, where pages scroll, it adds room at the
// end of the page (it's mounted after the page, in MainLayout's <main>), so a
// page scrolled to its end, a grid's paging included, clears it; wider pages
// whose table fills the window would scroll for it. It opens by itself the
// first time it shows on this device, and "Hide this" hides it on this device
// (both in localStorage, gettingStartedFlags.js; Settings > Display brings it
// back).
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
import { use, useEffect, useState, useSyncExternalStore } from "react";
import { useLocation, useRouteLoaderData } from "react-router";
import {
  getAssistantDrawerWidth,
  subscribeAssistantDrawerWidth,
} from "../../Assistant/assistantDrawerWidth";
import { StateContext } from "../../Context";
import { routeIds } from "../../Routes/routes";
import GettingStarted from "./GettingStarted";
import {
  markOpenedHere,
  openedBeforeHere,
  setHiddenHere,
  useHiddenHere,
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
  const { setupProgress } = useRouteLoaderData(routeIds.main) ?? {};
  const { setSnackbar } = use(StateContext);
  const theme = useTheme();
  // Window width: it's chrome, like the top bar
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [shownPath, setShownPath] = useState(pathname);
  const hidden = useHiddenHere();
  const [openedBefore, setOpenedBefore] = useState(openedBeforeHere);
  const assistantWidth = useSyncExternalStore(
    subscribeAssistantDrawerWidth,
    getAssistantDrawerWidth,
  );
  const { allDone, doneCount, steps } = gettingStartedSteps(setupProgress);
  // The count when the page loaded: a tick after it pulses the button
  const [startCount] = useState(doneCount);

  // The first time it shows (progress arrives with the first load, or after
  // registering), it opens by itself
  if (opensByItself(setupProgress, { hidden, openedBefore })) {
    setOpenedBefore(true);
    setOpen(true);
  }
  // Another page: on a phone the checklist covers it, so it closes
  if (pathname !== shownPath) {
    setShownPath(pathname);
    if (isPhone) setOpen(false);
  }
  useEffect(() => {
    if (openedBefore) markOpenedHere();
  }, [openedBefore]);

  if (!showsGettingStarted(setupProgress, { hidden, open })) return null;
  const progressText = `${doneCount} of ${steps.length}`;
  const stepsLeft = steps.length - doneCount;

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
              // The page a starter set opens says what to do next too
              onAdded={(text) =>
                setSnackbar({ severity: "success", children: text })
              }
              // Also for a link to the page already open, which moves nowhere
              onFollow={() => {
                if (isPhone) setOpen(false);
              }}
              onClose={() => setOpen(false)}
              onHide={() => {
                setHiddenHere(true);
                setOpen(false);
              }}
            />
          </Paper>
        </Grow>
        <Fab
          color="primary"
          variant={isPhone ? "circular" : "extended"}
          aria-label={`Getting started, ${progressText} done`}
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          sx={{
            flexShrink: 0,
            gap: 1,
            animation:
              doneCount !== startCount
                ? `${doneCount % 2 ? pulseA : pulseB} 1.2s ease-out 2`
                : "none",
          }}
        >
          <Badge
            color="warning"
            badgeContent={stepsLeft}
            invisible={!isPhone || allDone}
            // The badge says the count; the button's name says it already
            slotProps={{ badge: { "aria-hidden": true } }}
          >
            <Checklist />
          </Badge>
          {!isPhone && `Getting started · ${progressText}`}
        </Fab>
      </Box>
    </>
  );
}
