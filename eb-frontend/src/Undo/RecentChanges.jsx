// The small arrow between the top bar's Undo and Redo: a list of the recent
// changes, newest first, where any of them can be undone by itself, and above
// them the ones that were undone, each with its Redo. One that depends on
// another says which goes first.
import {
  Add,
  ArrowDropDown,
  CallSplit,
  CheckCircleOutlined,
  DeleteOutlined,
  EditOutlined,
  LockOutlined,
  PaymentsOutlined,
  UploadFile,
} from "@mui/icons-material";
import {
  Avatar,
  Button,
  IconButton,
  List,
  ListItem,
  ListItemAvatar,
  ListItemText,
  Popover,
  Tooltip,
  Typography,
  alpha,
} from "@mui/material";
import { DateTime } from "luxon";
import { useState } from "react";
import { PRIVACY_IN_MENU, usePrivacyMode } from "../Privacy/privacyMode";
import { fetchWrapper } from "../utils/api";
import { buildMap } from "../utils/common";
import { describeStep, detailStep } from "./undoResources";
import { recentChanges, undoneChanges } from "./undoStack";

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

// Each kind of step's icon and colour; an edit's for a kind not listed
const EDIT_LOOK = { Icon: EditOutlined, colour: "primary" };
const LOOKS = {
  create: { Icon: Add, colour: "success" },
  starter: { Icon: Add, colour: "success" },
  import: { Icon: UploadFile, colour: "success" },
  delete: { Icon: DeleteOutlined, colour: "error" },
  deleteMoved: { Icon: DeleteOutlined, colour: "error" },
  payChange: { Icon: PaymentsOutlined, colour: "primary" },
  split: { Icon: CallSplit, colour: "primary" },
  check: { Icon: CheckCircleOutlined, colour: "success" },
};

/** `onRun(direction, step)` undoes or redoes that change. */
export default function RecentChanges({ disabled, onRun }) {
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
  const run = (direction, step) => {
    close();
    onRun(direction, step);
  };

  const done = open ? recentChanges() : [];
  const undone = open ? undoneChanges() : [];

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
            sx: { width: 400, maxHeight: "70vh", borderRadius: 2 },
          },
        }}
      >
        {undone.length > 0 && (
          <Changes
            title="Undone"
            changes={undone}
            direction="redo"
            names={names}
            onRun={run}
          />
        )}
        {done.length > 0 && (
          <Changes
            title="Recent changes"
            changes={done}
            direction="undo"
            names={names}
            onRun={run}
          />
        )}
      </Popover>
    </>
  );
}

// One of the two lists; `direction` is what its buttons do
function Changes({ title, changes, direction, names, onRun }) {
  const detailOf = (step) => (names ? detailStep(step, names) : "");
  const nameOf = (step) =>
    [describeStep(step), detailOf(step)].filter(Boolean).join(": ");
  const verb = capitalized(direction);

  return (
    <>
      <Typography variant="subtitle1" component="h2" sx={{ px: 2, pt: 1.5 }}>
        {title}
      </Typography>
      <List aria-label={title} sx={{ pt: 0.5 }}>
        {changes.map(({ step, position, at, lockedBy }) => {
          const { Icon, colour } = LOOKS[step.kind] ?? EDIT_LOOK;
          return (
            <ListItem key={position} sx={{ gap: 1, py: 0.5 }}>
              <ListItemAvatar
                sx={{ minWidth: 44, opacity: lockedBy ? 0.6 : 1 }}
              >
                <Avatar
                  sx={{
                    width: 32,
                    height: 32,
                    color: `${colour}.main`,
                    bgcolor: (theme) => alpha(theme.palette[colour].main, 0.16),
                  }}
                >
                  <Icon fontSize="small" />
                </Avatar>
              </ListItemAvatar>
              <ListItemText
                primary={capitalized(describeStep(step))}
                secondary={
                  <>
                    {[
                      DateTime.fromMillis(at).toLocaleString(
                        DateTime.TIME_SIMPLE,
                      ),
                      detailOf(step),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {lockedBy && (
                      <Typography
                        variant="caption"
                        component="span"
                        sx={{ display: "flex", gap: 0.5, mt: 0.25 }}
                      >
                        <LockOutlined sx={{ fontSize: "1rem" }} />
                        <span>
                          {verb} this first: {nameOf(lockedBy)}
                        </span>
                      </Typography>
                    )}
                  </>
                }
                slotProps={{
                  primary: {
                    variant: "body2",
                    sx: {
                      fontWeight: "fontWeightMedium",
                      color: lockedBy ? "text.secondary" : undefined,
                    },
                  },
                }}
              />
              {!lockedBy && (
                <Button
                  size="small"
                  variant="outlined"
                  aria-label={`${verb} ${nameOf(step)}`}
                  onClick={() => onRun(direction, step)}
                >
                  {verb}
                </Button>
              )}
            </ListItem>
          );
        })}
      </List>
    </>
  );
}
