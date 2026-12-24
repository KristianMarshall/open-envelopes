// Send feedback on an install that sends nothing itself (someone else's):
// says that feedback goes on GitHub, in public, and opens it there.
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { OpenInNew } from "@mui/icons-material";
import packageInfo from "../../../package.json";
import { publicIssueUrl } from "./feedbackDetails";

export default function PublicFeedbackDialog({ onClose }) {
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" aria-labelledby="feedback-title">
      <DialogTitle id="feedback-title">Send feedback</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <DialogContentText>
          Open Envelopes is built in the open, and feedback goes on GitHub. You&apos;ll need an
          account there.
        </DialogContentText>
        <DialogContentText>
          Anyone can read what you post, so leave out names and amounts. Nothing is sent from here:
          GitHub opens with only the app&apos;s version filled in.
        </DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          component="a"
          nativeButton={false}
          href={publicIssueUrl(packageInfo.version)}
          target="_blank"
          rel="noopener noreferrer"
          endIcon={<OpenInNew />}
          onClick={onClose}
        >
          Open GitHub
        </Button>
      </DialogActions>
    </Dialog>
  );
}
