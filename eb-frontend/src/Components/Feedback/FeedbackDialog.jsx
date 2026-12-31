// The Send feedback form: a comment to the team, with what goes along with it
// in plain sight (docs/code/feedback.md). For one of the assistant's answers it
// is Report this answer: the answer goes along too, unless its box is
// unchecked, and a comment isn't needed. A comment that couldn't be sent
// stays in the form, to try again or copy.
import { use, useState } from "react";
import { useLocation } from "react-router";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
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
const ANSWER_KINDS = [
  { kind: "answerWrong", label: "It's wrong", asks: "What should it have said?" },
  { kind: "answerHarmful", label: "It's harmful or offensive", asks: "What's harmful about it?" },
  { kind: "answerOther", label: "Something else", asks: "What's the trouble with it?" },
];
// The server's limits
const MAX_MESSAGE = 5000;
const MAX_ANSWER = 5000;
const MAX_ERROR = 1000;

/**
 * @param {Object} props
 * @param {{ from: string, budget: string }} props.sender - Who the server says it is from
 * @param {string} [props.error] - The error the person is looking at
 * @param {string} [props.answer] - The assistant's answer to report
 * @param {() => void} props.onClose
 */
export default function FeedbackDialog({ sender, error, answer, onClose }) {
  const { setSnackbar } = use(StateContext);
  const { pathname } = useLocation();
  const kinds = answer ? ANSWER_KINDS : KINDS;
  const [kind, setKind] = useState(kinds[0].kind);
  const [withAnswer, setWithAnswer] = useState(true);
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
      await fetchWrapper({
        method: "POST",
        url: "feedback",
        body: {
          kind,
          // A report needs no comment, but every issue needs a first line
          message: message.trim() ? message : kinds.find((choice) => choice.kind === kind).label,
          ...details,
          ...(answer && withAnswer && { answer: answer.slice(0, MAX_ANSWER) }),
        },
      });
      setSnackbar({ severity: "success", children: "Sent to the team. Thank you, this really helps!" });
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
      <DialogTitle id="feedback-title">{answer ? "Report this answer" : "Send feedback"}</DialogTitle>
      <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <DialogContentText>Goes to the team that makes Open Envelopes.</DialogContentText>
        <ToggleButtonGroup
          exclusive
          fullWidth
          color="primary"
          value={kind}
          // null when the chosen one is tapped again
          onChange={(_event, value) => value && setKind(value)}
          aria-label={answer ? "What's wrong with it" : "What it's about"}
        >
          {kinds.map(({ kind: value, label }) => (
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
          placeholder={kinds.find((choice) => choice.kind === kind).asks + (answer ? " (optional)" : "")}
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
          {answer && (
            <>
              <FormControlLabel
                control={<Checkbox checked={withAnswer} onChange={(event) => setWithAnswer(event.target.checked)} />}
                label="The answer, with any names and amounts in it"
              />
              {withAnswer && (
                <Typography
                  variant="body2"
                  sx={{ maxHeight: 160, overflowY: "auto", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
                >
                  {answer.slice(0, MAX_ANSWER)}
                </Typography>
              )}
            </>
          )}
          <Typography variant="body2" sx={{ mt: 1.5, display: "flex", gap: 1, color: "success.main" }}>
            <Lock fontSize="small" />
            {answer ? "The rest of your chat and your budget stay here." : "Your amounts, envelopes and transactions stay here."}
          </Typography>
        </Paper>
        {failed && (
          <Alert severity="error">
            That didn&apos;t go through.{" "}
            {message.trim()
              ? "Your words are still here, so try again in a minute, or copy them to send later."
              : "Try again in a minute."}
          </Alert>
        )}
        {copied && <Alert severity="success">Copied.</Alert>}
      </DialogContent>
      <DialogActions>
        {failed && message.trim() && <Button onClick={copy}>Copy</Button>}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="submit" variant="contained" disabled={busy || !(answer || message.trim())}>
          {failed ? "Try again" : "Send"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
