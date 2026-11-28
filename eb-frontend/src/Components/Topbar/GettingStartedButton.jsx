// The top bar's "?" (Getting started): shown while a step of the budget's
// setup is left (the main layout loader's setupProgress), with a dot like the
// update notice's. A click opens or closes the checklist (GettingStarted.jsx)
// in a non-modal popper under it, which doesn't close on a click elsewhere.
// Moving to another page (its links or the menu) shrinks an open checklist to
// a one-line bar under the "?", so it doesn't cover the page being worked on
// (Budget Config's pay sits right under it); a click on the bar opens it
// again. On a phone even the bar is too much, so it closes there. It opens by
// itself the first time it shows on this device, and "Hide this" hides it on
// this device (both in localStorage, gettingStartedFlags.js; Settings >
// Display brings it back).
import { Close, ExpandMore, HelpOutlineOutlined } from "@mui/icons-material";
import {
  Badge,
  ButtonBase,
  IconButton,
  Paper,
  Popper,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import { keyframes } from "@mui/material/styles";
import { use, useEffect, useState } from "react";
import { useLocation, useRouteLoaderData } from "react-router";
import { StateContext } from "../../Context";
import { routeIds } from "../../Routes/routes";
import GettingStarted from "../GettingStarted/GettingStarted";
import {
  markOpenedHere,
  openedBeforeHere,
  setHiddenHere,
  useHiddenHere,
} from "../GettingStarted/gettingStartedFlags";
import {
  gettingStartedSteps,
  opensByItself,
  showsGettingStarted,
} from "../GettingStarted/gettingStartedSteps";

// The checklist and its bar hang from the top bar: an outline, and in the
// dark scheme a lighter surface (Paper's own is close to the grey top bar's),
// so they stand out from it
const surface = (theme) => ({
  border: 1,
  borderColor: "divider",
  ...theme.applyStyles("dark", {
    backgroundColor: theme.palette.grey[800],
    backgroundImage: "none",
  }),
});

// The bar lights up when it appears and when a step ticks off
const flash = keyframes`
  from { background-color: rgba(46, 125, 50, 0.35); }
`;

export default function GettingStartedButton() {
  const { setupProgress } = useRouteLoaderData(routeIds.main) ?? {};
  const { setSnackbar } = use(StateContext);
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const { pathname } = useLocation();
  const [anchorEl, setAnchorEl] = useState(null);
  // "closed", "open" (the checklist) or "bar" (shrunk to one line)
  const [view, setView] = useState("closed");
  const [shownPath, setShownPath] = useState(pathname);
  const hidden = useHiddenHere();
  const [openedBefore, setOpenedBefore] = useState(openedBeforeHere);

  // The first time it shows (progress arrives with the first load, or after
  // registering), it opens by itself
  if (opensByItself(setupProgress, { hidden, openedBefore })) {
    setOpenedBefore(true);
    setView("open");
  }
  // Another page: an open checklist shrinks out of its way
  if (pathname !== shownPath) {
    setShownPath(pathname);
    if (view === "open") setView(isPhone ? "closed" : "bar");
  }
  useEffect(() => {
    if (openedBefore) markOpenedHere();
  }, [openedBefore]);

  const open = view !== "closed";
  if (!showsGettingStarted(setupProgress, { hidden, open })) return null;
  const { allDone, doneCount, steps } = gettingStartedSteps(setupProgress);

  return (
    <>
      <Tooltip title="Getting started" describeChild disableInteractive>
        <IconButton
          ref={setAnchorEl}
          color="inherit"
          // Slimmer on phones, as the assistant's button is
          sx={{ p: { xs: 0.5, sm: 1 } }}
          aria-label="Getting started"
          aria-expanded={view === "open"}
          onClick={() => setView(view === "open" ? "closed" : "open")}
        >
          <Badge color="warning" variant="dot" invisible={allDone}>
            <HelpOutlineOutlined />
          </Badge>
        </IconButton>
      </Tooltip>
      <Popper
        // The button's element is known after the first render
        open={open && Boolean(anchorEl)}
        anchorEl={anchorEl}
        placement="bottom-end"
        // Popper's own role is "tooltip"; the checklist inside is a dialog
        role="presentation"
        // The bar tucks up against the top bar, clear of the page's headings
        modifiers={[{ name: "offset", options: { offset: [0, view === "bar" ? 0 : 8] } }]}
        // Above the top bar and the assistant's drawer, below dialogs
        sx={{ zIndex: theme.zIndex.drawer + 6 }}
      >
        {view === "bar" ? (
          <Paper
            // A new key on each tick replays the flash
            key={doneCount}
            elevation={8}
            sx={[
              surface,
              {
                display: "flex",
                alignItems: "center",
                animation: `${flash} 1.5s ease-out`,
              },
            ]}
          >
            <ButtonBase
              sx={{
                pl: 1.5,
                pr: 0.5,
                py: 1,
                gap: 0.5,
                borderRadius: "inherit",
              }}
              aria-label={`Open getting started, ${doneCount} of ${steps.length} done`}
              onClick={() => setView("open")}
            >
              <Typography variant="body2">
                Getting started · {doneCount} of {steps.length}
              </Typography>
              <ExpandMore fontSize="small" />
            </ButtonBase>
            <IconButton
              aria-label="Close getting started"
              size="small"
              sx={{ mr: 0.5 }}
              onClick={() => setView("closed")}
            >
              <Close fontSize="small" />
            </IconButton>
          </Paper>
        ) : (
          <Paper
            elevation={8}
            sx={[
              surface,
              {
                width: 360,
                maxWidth: "calc(100vw - 32px)",
                maxHeight: "calc(100dvh - 80px)",
                overflowY: "auto",
              },
            ]}
            onKeyDown={(event) => {
              if (event.key === "Escape") setView("closed");
            }}
          >
            <GettingStarted
              progress={setupProgress}
              // The checklist shrinks to its bar on the page a starter set
              // opens, so what to do next is said there too
              onAdded={(text) =>
                setSnackbar({ severity: "success", children: text })
              }
              // Also for a link to the page already open, which moves nowhere
              onFollow={() => setView(isPhone ? "closed" : "bar")}
              onClose={() => setView("closed")}
              onHide={() => {
                setHiddenHere(true);
                setView("closed");
              }}
            />
          </Paper>
        )}
      </Popper>
    </>
  );
}
