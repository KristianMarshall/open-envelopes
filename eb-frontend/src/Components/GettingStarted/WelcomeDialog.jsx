// The welcome: shown once per user, before the getting-started checklist
// first opens (GettingStartedFab.jsx decides when and saves the answer; the
// `userWelcomed` flag is on the user row). Three answers: a look around, the
// checklist, or no checklist. Someone invited into a budget that's already
// set up gets only the first and the last. There is no way to close it
// without answering, so the flag is always set by a button.
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from "@mui/material";
import { useId } from "react";

/**
 * @param {object} props
 * @param {boolean} props.open
 * @param {boolean} props.budgetIsSetUp - the budget is set up already, so
 *   there is nothing to help with
 * @param {() => void} props.onShowMeAround
 * @param {() => void} props.onSetUp - "I get it, help me set up"
 * @param {() => void} props.onNah - "Nah, I've got this": hides the checklist
 */
export default function WelcomeDialog({ open, budgetIsSetUp, onShowMeAround, onSetUp, onNah }) {
  const titleId = useId();
  return (
    <Dialog open={open} fullWidth maxWidth="xs" aria-labelledby={titleId}>
      <Box sx={{ display: "flex", justifyContent: "center", pt: 3 }}>
        {/* The light envelope on the accent colour, as in the top bar */}
        <Box
          sx={{
            bgcolor: "primary.main",
            borderRadius: 3,
            p: 1.5,
            display: "flex",
            boxShadow: 3,
          }}
        >
          <img src="/logo-day-192x192.png" alt="" width={64} height={64} />
        </Box>
      </Box>
      <DialogTitle id={titleId} sx={{ textAlign: "center" }}>
        Welcome to Open Envelopes 👋
      </DialogTitle>
      <DialogContent>
        <DialogContentText sx={{ textAlign: "center" }}>
          {budgetIsSetUp
            ? "Your household's budget is already set up, so you can jump right in. Want a quick look around first?"
            : "Give every dollar a job, and it stays where you put it. Setting up takes a few minutes, and we'll walk you through it, or you can take a quick look around first."}
        </DialogContentText>
      </DialogContent>
      <DialogActions
        sx={{
          flexDirection: "column",
          alignItems: "stretch",
          gap: 1,
          px: 3,
          pb: 3,
          // MUI spaces actions with a left margin, which a column doesn't want
          "& > :not(style) ~ :not(style)": { ml: 0 },
        }}
      >
        <Button variant="contained" onClick={onShowMeAround}>
          Show me around
        </Button>
        {!budgetIsSetUp && (
          <Button variant="outlined" onClick={onSetUp}>
            I get it, help me set up
          </Button>
        )}
        <Button onClick={onNah}>Nah, I&apos;ve got this</Button>
      </DialogActions>
    </Dialog>
  );
}
