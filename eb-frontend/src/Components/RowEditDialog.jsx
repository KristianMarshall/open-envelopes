import { useEffect, useId, useRef, useState } from "react";
import {
  Alert,
  AppBar,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  Toolbar,
  Typography,
} from "@mui/material";
import { Delete } from "@mui/icons-material";

/**
 * A full-screen dialog to edit or add one row, for grids in list view (which
 * has no inline editing). The fields are `children`; the owner keeps their
 * values and validates them. The title is at the top; Cancel and Save are in
 * a bar at the bottom (above the on-screen keyboard while it is open).
 *
 * - `onSave()` runs on Save (and Enter in a text field). When it resolves the
 *   dialog closes through `onClose`, unless it returns `false` (the owner
 *   showed its own field errors). A thrown error stays in the dialog as an
 *   alert, with the message.
 * - `onDelete()` (optional) works the same way and shows a Delete button
 *   below the fields.
 * - While either runs the buttons are disabled (`busy`).
 * - `error` is an extra message to show at the top, e.g. a validation summary.
 * - The browser's (a phone's) back button closes the dialog and stays on the
 *   page: the dialog adds a history entry while it is open.
 *
 * Mount it only while it is open, so the owner's field state starts fresh.
 */
export default function RowEditDialog({
  title,
  children,
  onClose,
  onSave,
  onDelete,
  deleteLabel = "Delete",
  saveLabel = "Save",
  error,
}) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);

  // Back closes the dialog instead of leaving the page. While open, the dialog
  // has its own history entry: a copy of the current one (so React Router
  // still sees its own state) with a marker.
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    // Pushed a moment after mounting: React's Strict Mode mounts, unmounts
    // and mounts again in development, and the back() of that unmount would
    // otherwise land after the second push and close the dialog
    let pushed = false;
    const timer = setTimeout(() => {
      window.history.pushState(
        { ...window.history.state, rowEditDialog: true },
        "",
      );
      pushed = true;
    });
    const onPopState = () => {
      if (!pushed || window.history.state?.rowEditDialog) return;
      pushed = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", onPopState);
      // Closed another way (Cancel, Save, Delete): drop the dialog's entry
      if (pushed && window.history.state?.rowEditDialog) window.history.back();
    };
  }, []);

  const run = async (action) => {
    setBusy(true);
    setFailure(null);
    try {
      if ((await action()) !== false) {
        onClose();
        return;
      }
    } catch (caught) {
      setFailure(caught.message || "Something went wrong");
    }
    setBusy(false);
  };

  const message = failure || error;
  const viewport = useVisualViewport();

  return (
    <Dialog
      open
      fullScreen
      onClose={busy ? undefined : onClose}
      aria-labelledby={titleId}
      slotProps={{
        // Fit the dialog to the part of the screen the keyboard leaves, so
        // its bottom bar (Cancel, Save) sits just above the keyboard
        root: viewport
          ? {
              style: {
                top: viewport.top,
                height: viewport.height,
                bottom: "auto",
              },
            }
          : undefined,
        paper: {
          component: "form",
          noValidate: true,
          "aria-busy": busy,
          onSubmit: (event) => {
            event.preventDefault();
            if (!busy) run(onSave);
          },
        },
      }}
    >
      <AppBar position="relative" color="default" elevation={1}>
        <Toolbar>
          {/* Not variant h6: the tests' screenshot.css hides the app title,
              `header .MuiTypography-h6`, and this bar is a <header> too */}
          <Typography
            id={titleId}
            component="h2"
            variant="subtitle1"
            noWrap
            sx={{
              flex: 1,
              minWidth: 0,
              textAlign: "center",
              fontSize: "1.25rem",
              fontWeight: 500,
            }}
          >
            {title}
          </Typography>
        </Toolbar>
      </AppBar>
      <DialogContent>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2, pt: 1 }}>
          {message && <Alert severity="error">{message}</Alert>}
          {children}
          {onDelete && (
            <Button
              type="button"
              color="error"
              variant="outlined"
              startIcon={<Delete />}
              disabled={busy}
              onClick={() => run(onDelete)}
              sx={{ mt: 2 }}
            >
              {deleteLabel}
            </Button>
          )}
        </Box>
      </DialogContent>
      {/* At the bottom, within reach of a thumb on a tall phone */}
      <DialogActions
        sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: "divider", gap: 1 }}
      >
        <Button
          type="button"
          variant="outlined"
          color="inherit"
          disabled={busy}
          onClick={onClose}
          sx={{ flex: 1 }}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={busy}
          startIcon={busy ? <CircularProgress size={16} /> : undefined}
          sx={{ flex: 1 }}
        >
          {saveLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/**
 * The visual viewport's top and height while an on-screen keyboard covers
 * part of the layout viewport (Chrome on Android and Safari only shrink the
 * visual one), else `null`.
 */
function useVisualViewport() {
  const [viewport, setViewport] = useState(null);
  useEffect(() => {
    const visual = window.visualViewport;
    if (!visual) return;
    const update = () => {
      const covered = window.innerHeight - visual.height > 1;
      setViewport(
        covered ? { top: visual.offsetTop, height: visual.height } : null,
      );
    };
    update();
    visual.addEventListener("resize", update);
    visual.addEventListener("scroll", update);
    return () => {
      visual.removeEventListener("resize", update);
      visual.removeEventListener("scroll", update);
    };
  }, []);
  return viewport;
}
