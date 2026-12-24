// The small arrow beside the top bar's Undo: a list of the recent changes,
// newest first, where any of them can be undone by itself. One that a later
// change depends on says which to undo first.
import { ArrowDropDown } from "@mui/icons-material";
import {
  Button,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
} from "@mui/material";
import { useState } from "react";
import { PRIVACY_IN_MENU, usePrivacyMode } from "../Privacy/privacyMode";
import { fetchWrapper } from "../utils/api";
import { buildMap } from "../utils/common";
import { describeStep, detailStep } from "./undoResources";
import { recentChanges } from "./undoStack";

async function fetchNames() {
  const [categories, vendors] = await Promise.all([
    fetchWrapper({ url: "category" }),
    fetchWrapper({ url: "vendor" }),
  ]);
  return {
    categoryMap: buildMap(categories, "categoryID"),
    vendorMap: buildMap(vendors, "vendorID"),
  };
}

const capitalized = (text) => text[0].toUpperCase() + text.slice(1);

/** `onUndo(step)` undoes that change. */
export default function RecentChanges({ disabled, onUndo }) {
  // Re-renders when privacy mode flips: the details show amounts
  usePrivacyMode();
  const [anchorEl, setAnchorEl] = useState(null);
  const [names, setNames] = useState(null);
  const [loading, setLoading] = useState(false);
  const open = Boolean(anchorEl);

  // Opens once the names are here, so a detail that arrives later can't move
  // a button from under a finger. Without them the changes have no details
  const show = async (event) => {
    const button = event.currentTarget;
    setLoading(true);
    try {
      setNames(await fetchNames());
    } catch (error) {
      console.warn(`No details for the recent changes: ${error.message}`);
    }
    setLoading(false);
    setAnchorEl(button);
  };
  const close = () => setAnchorEl(null);

  const detailOf = (step) => (names ? detailStep(step, names) : "");
  const nameOf = (step) =>
    [describeStep(step), detailOf(step)].filter(Boolean).join(": ");

  return (
    <>
      <Tooltip title="Recent changes">
        <span>
          <IconButton
            color="inherit"
            aria-label="Recent changes"
            aria-haspopup="dialog"
            disabled={disabled}
            loading={loading}
            onClick={show}
            // Narrow and close to Undo, which it belongs to; closer still on
            // the narrowest phones, where the title needs the room
            sx={{ px: 0, mx: -1, [`@media ${PRIVACY_IN_MENU}`]: { mx: -1.5 } }}
          >
            <ArrowDropDown />
          </IconButton>
        </span>
      </Tooltip>
      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        transformOrigin={{ vertical: "top", horizontal: "center" }}
        slotProps={{
          paper: {
            role: "dialog",
            "aria-label": "Recent changes",
            sx: { width: 380, maxHeight: "70vh" },
          },
        }}
      >
        <Typography variant="subtitle1" component="h2" sx={{ px: 2, pt: 1.5 }}>
          Recent changes
        </Typography>
        <List>
          {open &&
            recentChanges().map(({ step, position, lockedBy }) => (
              <ListItem key={position} sx={{ gap: 2 }}>
                <ListItemText
                  primary={capitalized(describeStep(step))}
                  secondary={
                    <>
                      {detailOf(step)}
                      {lockedBy && (
                        <Typography
                          variant="body2"
                          component="span"
                          sx={{ display: "block" }}
                        >
                          Undo this first: {nameOf(lockedBy)}
                        </Typography>
                      )}
                    </>
                  }
                />
                <Button
                  size="small"
                  disabled={Boolean(lockedBy)}
                  aria-label={`Undo ${nameOf(step)}`}
                  onClick={() => {
                    close();
                    onUndo(step);
                  }}
                >
                  Undo
                </Button>
              </ListItem>
            ))}
        </List>
      </Popover>
    </>
  );
}
