// The Send feedback form: a comment to Kristian, with what goes along with it
// in plain sight (docs/code/feedback.md). A comment that couldn't be sent
// stays in the form, to try again or copy.
import { use, useState } from "react";
import { useLocation } from "react-router";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import { Lock } from "@mui/icons-material";
import packageInfo from "../../../package.json";
import { StateContext } from "../../Context";
import { fetchWrapper } from "../../utils/api";
import { appText, pageName } from "./feedbackDetails";

// The server's kinds (eb-backend/utils/feedbackIssue.js), and what each asks
const KINDS = [
  { kind: "wrong", label: "Something's wrong", asks: "What happened, and what did you expect?" },
  { kind: "idea", label: "An idea", asks: "What would make this easier or better?" },
  { kind: "other", label: "Something else", asks: "What would you like to say?" },
];
// The server's limits
const MAX_MESSAGE = 5000;
const MAX_ERROR = 1000;

/**
 * @param {Object} props
 * @param {{ from: string, budget: string }} props.sender - Who the server says it is from
 * @param {string} [props.error] - The error the person is looking at
 * @param {() => void} props.onClose
 */
export default function FeedbackDialog({ sender, error, onClose }) {
  const { setSnackbar } = use(StateContext);
  const { pathname } = useLocation();
  const [kind, setKind] = useState("wrong");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  // As it was when the form opened: a phone's keyboard makes the window smaller
  const [details] = useState(() => ({
    page: pageName(pathname),
    app: appText(packageInfo.version, window),
    ...(error && { error: error.slice(0, MAX_ERROR) }),
  }));

  const send = async (event) => {
    event.preventDefault();
    setBusy(true);
    setFailed(false);
    setCopied(false);
    try {
      await fetchWrapper({ method: "POST", url: "feedback", body: { kind, message, ...details } });
      setSnackbar({ severity: "success", children: "Sent to Kristian. Thank you, this really helps!" });
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };

  const copy = () =>
    navigator.clipboard.writeText(message).then(
      () => setCopied(true),
      () => setCopied(false),
    );

  // A tap beside the form doesn't throw away what was typed
  const close = (_event, reason) => {
    if (reason === "backdropClick" && message.trim()) return;
    onClose();
  };

  const sentAlong = [
    ["From", `${sender.from}, ${sender.budget} budget`],
    ["Page", details.page],
    ["App", details.app],
    ...(details.error ? [["Error", details.error]] : []),
  ];

  return (
    <Dialog
      open
      onClose={close}
      fullWidth
      maxWidth="sm"
      aria-labelledby="feedback-title"
      slotProps={{
        paper: {
          // The form itself, so its middle scrolls when a phone's keyboard is up
          component: "form",
          onSubmit: send,
          // Nearly the whole width of a phone
          sx: { m: { xs: 1, sm: 4 }, width: { xs: "calc(100% - 16px)" }, maxHeight: { xs: "calc(100% - 16px)" } },
        },
      }}
    >
      <DialogTitle id="feedback-title">Send feedback</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <DialogContentText>Goes to Kristian, who makes Open Envelopes.</DialogContentText>
        <ToggleButtonGroup
          exclusive
          fullWidth
          color="primary"
          value={kind}
          // null when the chosen one is tapped again
          onChange={(_event, value) => value && setKind(value)}
          aria-label="What it's about"
        >
          {KINDS.map(({ kind: value, label }) => (
            <ToggleButton key={value} value={value} sx={{ textTransform: "none", lineHeight: 1.3 }}>
              {label}
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
        <TextField
          multiline
          minRows={4}
          maxRows={10}
          fullWidth
          autoFocus
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={KINDS.find((choice) => choice.kind === kind).asks}
          slotProps={{ htmlInput: { "aria-label": "Your feedback", maxLength: MAX_MESSAGE } }}
        />
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Typography variant="subtitle2" component="h3" gutterBottom>
            Sent along with it
          </Typography>
          <Box
            component="dl"
            sx={{ m: 0, display: "grid", gridTemplateColumns: "auto minmax(0, 1fr)", columnGap: 2, rowGap: 0.5 }}
          >
            {sentAlong.map(([name, value]) => (
              <Box key={name} sx={{ display: "contents" }}>
                <Typography component="dt" variant="body2" sx={{ color: "text.secondary" }}>
                  {name}
                </Typography>
                <Typography component="dd" variant="body2" sx={{ m: 0, overflowWrap: "anywhere" }}>
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
          <Typography variant="body2" sx={{ mt: 1.5, display: "flex", gap: 1, color: "success.main" }}>
            <Lock fontSize="small" />
            Your amounts, envelopes and transactions stay here.
          </Typography>
        </Paper>
        {failed && (
          <Alert severity="error">
            That didn&apos;t go through. Your words are still here, so try again in a minute, or copy
            them and send them to Kristian another way.
          </Alert>
        )}
        {copied && <Alert severity="success">Copied.</Alert>}
      </DialogContent>
      <DialogActions>
        {failed && <Button onClick={copy}>Copy</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !message.trim()}>
          {failed ? "Try again" : "Send"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
