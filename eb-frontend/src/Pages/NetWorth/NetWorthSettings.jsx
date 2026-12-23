import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import NetWorthItems from "./NetWorthItems";

/**
 * The Net Worth page's settings dialog: the items editor (shared with
 * Settings > Net Worth) between a title and a Close button.
 */
export default function NetWorthSettings({ open, onClose }) {
  const theme = useTheme();
  // Full screen on a phone; the title and the Close button stay in view while
  // the content scrolls between them
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullScreen={fullScreen}
      fullWidth
      maxWidth="sm"
      aria-labelledby="net-worth-settings-title"
    >
      <DialogTitle id="net-worth-settings-title">Net worth settings</DialogTitle>
      <DialogContent>
        <NetWorthItems />
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
