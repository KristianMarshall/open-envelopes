// The top bar's "?" (Getting started): shown while a step of the budget's
// setup is left (the main layout loader's setupProgress), with a dot like the
// update notice's. A click opens or closes the checklist (GettingStarted.jsx)
// in a non-modal popper under it, which stays open from page to page (the top
// bar stays mounted) and doesn't close on a click elsewhere; on a phone it
// would cover the page, so following one of its links closes it there. It
// opens by itself the first time it shows on this device, and "Hide this"
// hides it on this device (both in localStorage).
import { HelpOutlineOutlined } from "@mui/icons-material";
import { Badge, IconButton, Paper, Popper, Tooltip, useMediaQuery, useTheme } from "@mui/material";
import { use, useEffect, useState } from "react";
import { useRouteLoaderData } from "react-router";
import { StateContext } from "../../Context";
import { routeIds } from "../../Routes/routes";
import GettingStarted from "../GettingStarted/GettingStarted";
import { gettingStartedSteps, opensByItself, showsGettingStarted } from "../GettingStarted/gettingStartedSteps";

const OPENED_KEY = "gettingStarted:opened";
const HIDDEN_KEY = "gettingStarted:hidden";

// Storage can be missing or blocked (a private window); the flags are only a
// convenience, so the checklist then works as on a new device
const readFlag = (key) => {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};
const writeFlag = (key) => {
  try {
    localStorage.setItem(key, "true");
  } catch {
    // see readFlag
  }
};

export default function GettingStartedButton() {
  const { setupProgress } = useRouteLoaderData(routeIds.main) ?? {};
  const { setSnackbar } = use(StateContext);
  const theme = useTheme();
  const isPhone = useMediaQuery(theme.breakpoints.down("sm"));
  const [anchorEl, setAnchorEl] = useState(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(() => readFlag(HIDDEN_KEY));
  const [openedBefore, setOpenedBefore] = useState(() => readFlag(OPENED_KEY));
  // What to do with a starter set just added, kept while the checklist closes
  const [note, setNote] = useState(null);

  // The first time it shows (progress arrives with the first load, or after
  // registering), it opens by itself
  if (opensByItself(setupProgress, { hidden, openedBefore })) {
    setOpenedBefore(true);
    setOpen(true);
  }
  useEffect(() => {
    if (openedBefore) writeFlag(OPENED_KEY);
  }, [openedBefore]);

  if (!showsGettingStarted(setupProgress, { hidden, open })) return null;
  const { allDone } = gettingStartedSteps(setupProgress);

  return (
    <>
      <Tooltip title="Getting started" describeChild disableInteractive>
        <IconButton
          ref={setAnchorEl}
          color="inherit"
          // Slimmer on phones, as the assistant's button is
          sx={{ p: { xs: 0.5, sm: 1 } }}
          aria-label="Getting started"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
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
        modifiers={[{ name: "offset", options: { offset: [0, 8] } }]}
        // Above the top bar and the assistant's drawer, below dialogs
        sx={{ zIndex: theme.zIndex.drawer + 6 }}
      >
        <Paper
          elevation={8}
          sx={{ width: 360, maxWidth: "calc(100vw - 32px)", maxHeight: "calc(100dvh - 80px)", overflowY: "auto" }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
        >
          <GettingStarted
            progress={setupProgress}
            note={note}
            onAdded={(text) => {
              setNote(text);
              // The checklist closes on a phone, so its note wouldn't be seen
              if (isPhone) setSnackbar({ severity: "success", children: text });
            }}
            onFollow={() => {
              if (isPhone) setOpen(false);
            }}
            onClose={() => setOpen(false)}
            onHide={() => {
              writeFlag(HIDDEN_KEY);
              setHidden(true);
              setOpen(false);
            }}
          />
        </Paper>
      </Popper>
    </>
  );
}
