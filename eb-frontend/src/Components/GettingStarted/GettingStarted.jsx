// The getting-started checklist, shown in the top bar's "?" popper
// (Components/Topbar/GettingStartedButton.jsx): four steps that tick
// themselves off from the data (gettingStartedSteps.js), the first one not
// done open with its text and buttons. Under every step's title, where it is
// done ("Settings › Accounts") links there. The accounts and envelopes steps
// can add a starter set (starterSets.js).
import { Close } from "@mui/icons-material";
import {
  Button,
  IconButton,
  Link,
  Stack,
  Step,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
} from "@mui/material";
import { use, useId, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate, useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { routes } from "../../Routes/routes";
import { gettingStartedSteps } from "./gettingStartedSteps";
import { addStarterAccounts, addStarterEnvelopes } from "./starterSets";

const ACCOUNTS_PATH = "/settings/accounts";
const BUDGET_PATH = "/settings/budget";

// Each step's title, its line of text and where it is done: `place` shows
// under the title of every step as a link there
const STEP_TEXT = {
  accounts: {
    title: "Add your accounts",
    place: { label: "Settings › Accounts", path: ACCOUNTS_PATH },
    text: "Add each bank account and card with today's balance.",
    // Its accounts exist, but none has money in it yet (the starter ones are $0)
    startedText:
      "Type each account's balance today in Starting Balance (that money goes to Available to Budget), and rename or delete the ones you don't need.",
  },
  pay: {
    title: "Set your pay",
    place: { label: "Settings › Budget Config", path: BUDGET_PATH },
    text: "Your average paycheque and how often it comes, in Budget Config's sidebar: what you have to budget each month.",
  },
  envelopes: {
    title: "Set up your envelopes",
    place: { label: "Settings › Budget Config", path: BUDGET_PATH },
    text: "Envelopes are where your money goes; To Allocate in Budget shows what's left to give them. Start from a list to edit, or build your own.",
    // Its envelopes exist, but none has an amount yet (the starter ones are $0)
    startedText:
      "Give each envelope its amount in the Budget column; To Allocate in Budget shows what's left. Rename, hide or delete the ones you don't need.",
  },
  gotPaid: {
    title: "Fill your envelopes",
    place: { label: "Envelope Transfer", path: routes.catTran },
    text: "Got Paid on Envelope Transfer moves your pay into every envelope.",
  },
};

// What to do with a starter set once it is in, said in a snackbar (the step
// then says it too, with `startedText`)
const ACCOUNTS_NOTE =
  "Added 3 accounts at $0. Type each one's balance today in Starting Balance.";
const ENVELOPES_NOTE =
  "Added the starter envelopes at $0. Give each one its amount in the Budget column.";

/**
 * @param {object} props
 * @param {object} props.progress - GET /api/setup-progress's answer
 * @param {(note: string) => void} props.onAdded - a starter set went in, with
 *   what to do next
 * @param {() => void} props.onFollow - a link or the assistant is being opened
 * @param {() => void} props.onClose
 * @param {() => void} props.onHide - "Hide this", once confirmed: not on this
 *   device again (Settings > Display brings it back)
 */
export default function GettingStarted({ progress, onAdded, onFollow, onClose, onHide }) {
  const titleId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const revalidator = useRevalidator();
  const { assistantEnabled, setAssistantOpen, setSnackbar } = use(StateContext);
  const [busy, setBusy] = useState(false);
  // "Hide this" asks first, saying where to bring it back
  const [confirmingHide, setConfirmingHide] = useState(false);
  const { steps, doneCount, openStep, allDone } = gettingStartedSteps(progress);

  // Adds a starter set, then opens the page to edit it on; the loaders run
  // again, which ticks the step off
  async function addStarter(add, path, nextNote) {
    setBusy(true);
    try {
      await add({ showRows: location.pathname === path });
      onAdded(nextNote);
      onFollow();
      await navigate(path);
      revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    } finally {
      setBusy(false);
    }
  }

  const linkButton = (path, label, variant = "outlined") => (
    <Button component={RouterLink} to={path} nativeButton={false} variant={variant} size="small" onClick={onFollow}>
      {label}
    </Button>
  );

  const actions = {
    accounts: (
      <>
        <Button
          variant="contained"
          size="small"
          disabled={busy}
          onClick={() => addStarter(addStarterAccounts, ACCOUNTS_PATH, ACCOUNTS_NOTE)}
        >
          Add starter accounts
        </Button>
        {linkButton(ACCOUNTS_PATH, "Add my own")}
      </>
    ),
    envelopes: (
      <>
        <Button
          variant="contained"
          size="small"
          disabled={busy}
          onClick={() => addStarter(addStarterEnvelopes, BUDGET_PATH, ENVELOPES_NOTE)}
        >
          Add starter envelopes
        </Button>
        {assistantEnabled && (
          <Button
            variant="outlined"
            size="small"
            onClick={() => {
              // The panel's empty chat offers "Set up my budget" first. The
              // checklist would sit over the panel's top, so it closes
              onClose();
              setAssistantOpen(true);
            }}
          >
            Set up with the assistant
          </Button>
        )}
        {linkButton(BUDGET_PATH, "Start from scratch")}
      </>
    ),
    // The pay and Got Paid have nothing to add here: their place's link
    // under the title opens the page
  };

  return (
    <Stack role="dialog" aria-labelledby={titleId} spacing={1.5} sx={{ p: 2 }}>
      <Stack direction="row" sx={{ alignItems: "flex-start" }}>
        <Stack sx={{ flexGrow: 1 }}>
          <Typography id={titleId} variant="subtitle1" component="h2">
            Getting started
          </Typography>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            {doneCount} of {steps.length} done
          </Typography>
        </Stack>
        <IconButton aria-label="Close getting started" size="small" edge="end" onClick={onClose}>
          <Close fontSize="small" />
        </IconButton>
      </Stack>
      <Stepper orientation="vertical" nonLinear activeStep={steps.findIndex((step) => step.id === openStep)}>
        {steps.map((step) => (
          <Step key={step.id} completed={step.done}>
            <StepLabel
              optional={
                <Link
                  component={RouterLink}
                  to={STEP_TEXT[step.id].place.path}
                  variant="caption"
                  underline="hover"
                  sx={{ color: "text.secondary" }}
                  onClick={onFollow}
                >
                  {STEP_TEXT[step.id].place.label}
                </Link>
              }
            >
              {STEP_TEXT[step.id].title}
            </StepLabel>
            <StepContent>
              <Typography variant="body2" sx={{ mb: actions[step.id] && !step.started ? 1 : 0 }}>
                {step.started ? STEP_TEXT[step.id].startedText : STEP_TEXT[step.id].text}
              </Typography>
              {/* A started step needs the page, not a starter set */}
              {actions[step.id] && !step.started && (
                <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                  {actions[step.id]}
                </Stack>
              )}
            </StepContent>
          </Step>
        ))}
      </Stepper>
      {allDone ? (
        <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
          <Typography variant="body2" sx={{ flexGrow: 1 }}>
            You&apos;re set up.
          </Typography>
          <Button variant="contained" size="small" onClick={onClose}>
            Done
          </Button>
        </Stack>
      ) : confirmingHide ? (
        <Stack spacing={1}>
          <Typography variant="body2">
            Hide the checklist on this device? You can bring it back in Settings › Display and updates.
          </Typography>
          <Stack direction="row" sx={{ gap: 1 }}>
            <Button variant="contained" size="small" onClick={onHide}>
              Hide it
            </Button>
            <Button size="small" onClick={() => setConfirmingHide(false)}>
              Keep it
            </Button>
          </Stack>
        </Stack>
      ) : (
        <Link
          component="button"
          variant="body2"
          onClick={() => setConfirmingHide(true)}
          sx={{ alignSelf: "flex-start" }}
        >
          Hide this
        </Link>
      )}
    </Stack>
  );
}
