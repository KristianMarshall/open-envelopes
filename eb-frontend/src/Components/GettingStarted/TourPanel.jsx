// The tour's button, in the bottom-right corner where the getting-started
// button sits, while a tour is on (tour.js's `useTour`; rendered by
// TourStyles.jsx, so it shows in the sample budget too, where the
// getting-started button doesn't). It looks like that button (an extended
// Fab) and replaces it meanwhile. Running, it reads "Tour · 3 of 9" and opens
// the tour's list: its parts, one per page, ticked once seen, each a jump,
// and End tour. Paused (the popover's x), it reads "Resume tour"; at the end
// of a page (a breather), "Next: Transactions"; either way a click carries
// on, and a small button beside it opens the list. It stays usable above the
// tour's overlay (tour.js raises `[data-tour-panel]`).
import { CheckCircle, Close, FormatListBulleted, RadioButtonUnchecked, Tour } from "@mui/icons-material";
import {
  Box,
  Button,
  Fab,
  GlobalStyles,
  Grow,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Paper,
  Stack,
  Typography,
  useTheme,
} from "@mui/material";
import { useId, useState, useSyncExternalStore } from "react";
import { getAssistantDrawerWidth, subscribeAssistantDrawerWidth } from "../../Assistant/assistantDrawerWidth";
import { cornerButtonShown } from "./cornerButtonRoom";
import { endTour, jumpToPart, resumeTour, useTour } from "./tour";

export default function TourPanel() {
  const tour = useTour();
  const theme = useTheme();
  const titleId = useId();
  const [open, setOpen] = useState(false);
  const assistantWidth = useSyncExternalStore(subscribeAssistantDrawerWidth, getAssistantDrawerWidth);
  // The next tour starts with its list closed
  if (!tour && open) setOpen(false);
  if (!tour) return null;

  const progress = `${tour.index + 1} of ${tour.total}`;
  // Paused, or at the end of a page: the button carries on
  const carriesOn = tour.paused || tour.next !== null;
  const label = tour.next ? `Next: ${tour.next}` : tour.paused ? "Resume tour" : `Tour · ${progress}`;

  return (
    <Box
      data-tour-panel
      sx={{
        position: "fixed",
        // As the getting-started button (GettingStartedFab.jsx)
        bottom: { xs: 16, sm: 24 },
        right: { xs: 16, sm: 24 + assistantWidth },
        // Above the docked Accounts panel, which it shares the corner with
        zIndex: theme.zIndex.drawer + 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-end",
        gap: 1.5,
        pointerEvents: "none",
        "& > *": { pointerEvents: "auto" },
      }}
    >
      <GlobalStyles styles={cornerButtonShown} />
      <Grow in={open} style={{ transformOrigin: "bottom right" }} unmountOnExit>
        <Paper
          elevation={8}
          role="dialog"
          aria-labelledby={titleId}
          sx={{ width: 300, maxWidth: "calc(100vw - 32px)", border: 1, borderColor: "divider", p: 2 }}
          onKeyDown={(event) => {
            if (event.key === "Escape") setOpen(false);
          }}
          // driver.js pauses the tour on Escape's keyup: this Escape is the list's
          onKeyUp={(event) => {
            if (event.key === "Escape") event.stopPropagation();
          }}
        >
          <Stack direction="row" sx={{ alignItems: "flex-start" }}>
            <Stack sx={{ flexGrow: 1 }}>
              <Typography id={titleId} variant="subtitle1" component="h2">
                The tour
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Stop {progress}
              </Typography>
            </Stack>
            <IconButton aria-label="Close the tour's list" size="small" edge="end" onClick={() => setOpen(false)}>
              <Close fontSize="small" />
            </IconButton>
          </Stack>
          {tour.parts.length > 0 && (
            <List dense aria-label="Parts of the tour">
              {tour.parts.map((part, index) => (
                <ListItemButton
                  key={part.name}
                  selected={part.current}
                  aria-current={part.current ? "step" : undefined}
                  onClick={() => {
                    setOpen(false);
                    jumpToPart(index);
                  }}
                >
                  <ListItemIcon sx={{ minWidth: 36 }}>
                    {part.seen ? (
                      <CheckCircle color="success" fontSize="small" titleAccess="Seen" />
                    ) : (
                      <RadioButtonUnchecked fontSize="small" sx={{ color: "text.disabled" }} />
                    )}
                  </ListItemIcon>
                  <ListItemText primary={part.name} />
                </ListItemButton>
              ))}
            </List>
          )}
          <Button size="small" onClick={endTour} sx={{ mt: 1 }}>
            End tour
          </Button>
        </Paper>
      </Grow>
      <Stack direction="row" sx={{ gap: 1, alignItems: "center" }}>
        {carriesOn && (
          <Fab
            size="small"
            aria-label="The tour's list"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            <FormatListBulleted />
          </Fab>
        )}
        <Fab
          data-tour="tour-button"
          color="primary"
          variant="extended"
          aria-expanded={carriesOn ? undefined : open}
          onClick={() => {
            if (!carriesOn) {
              setOpen(!open);
              return;
            }
            setOpen(false);
            resumeTour();
          }}
          sx={{ gap: 1 }}
        >
          <Tour />
          {label}
        </Fab>
      </Stack>
    </Box>
  );
}
