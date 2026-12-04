// The getting-started checklist, opened from the button in the bottom-right
// corner (GettingStartedFab.jsx). Its steps tick themselves off from the data
// (gettingStartedSteps.js). It links to no page: a click on any step's title,
// done or not, starts that step's tour (onShowMe, tour.js), which closes the
// checklist. First the four setup steps in a Stepper, the first one not done
// open with its text, Show me and, for the accounts and envelopes steps, a
// starter set (starterSets.js). Once they are done it says "You're set up"
// and lists the optional next steps in the same Stepper: a title starts its
// tour, the first step neither done nor skipped is open with its buttons and
// Skip (PATCH /api/setup-progress, the household's), a skipped one has Undo
// skip. The install step's button is the browser's own prompt
// (installPrompt.js).
import { Close } from "@mui/icons-material";
import {
  Button,
  IconButton,
  Link,
  Stack,
  Step,
  StepButton,
  StepContent,
  Stepper,
  Typography,
} from "@mui/material";
import { use, useId, useState } from "react";
import { useLocation, useNavigate, useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { fetchWrapper } from "../../utils/api";
import { gettingStartedSteps, NEXT_STEPS } from "./gettingStartedSteps";
import { promptInstall, useInstallPrompt } from "./installPrompt";
import { addStarterAccounts, addStarterEnvelopes } from "./starterSets";

const ACCOUNTS_PATH = "/settings/accounts";
const BUDGET_PATH = "/settings/budget";

// Each setup step's title and its line of text
const STEP_TEXT = {
  accounts: {
    title: "Add your accounts",
    text: "Add each bank account and card with today's balance.",
    // Its accounts exist, but none has money in it yet (the starter ones are $0)
    startedText:
      "Type each account's balance today in Starting Balance (that money goes to Available to Budget), and rename or delete the ones you don't need.",
  },
  pay: {
    title: "Set your pay",
    text: "Your average paycheque and how often it comes, in Budget Config's sidebar: what you have to budget each month.",
  },
  envelopes: {
    title: "Set up your envelopes",
    text: "Envelopes are where your money goes; To Allocate in Budget shows what's left to give them. Start from a list to edit, or build your own.",
    // Its envelopes exist, but none has an amount yet (the starter ones are $0)
    startedText:
      "Give each envelope its amount in the Budget column; To Allocate in Budget shows what's left. Rename, hide or delete the ones you don't need.",
  },
  gotPaid: {
    title: "Fill your envelopes",
    text: "Got Paid on Envelope Transfer moves your pay into every envelope.",
  },
};

// What to do with a starter set once it is in, said in a snackbar (the step
// then says it too, with `startedText`)
const ACCOUNTS_NOTE =
  "Added 3 accounts at $0. Type each one's balance today in Starting Balance.";
const ENVELOPES_NOTE =
  "Added the starter envelopes at $0. Give each one its amount in the Budget column.";

// The install step's line when the browser didn't offer its prompt
const INSTALL_ELSEWHERE = ' Look for "Install app" or "Add to Home screen" in your browser\'s menu.';

/**
 * @param {object} props
 * @param {object} props.progress - GET /api/setup-progress's answer
 * @param {object} props.updates - GET /api/updates's answer (the updates
 *   step shows while the updater reports)
 * @param {(note: string) => void} props.onAdded - a starter set went in, with
 *   what to do next
 * @param {() => void} props.onClose
 * @param {(stepId: string) => void} props.onShowMe - starts the step's tour
 * @param {() => void} props.onHide - "Hide this", once confirmed: hidden for
 *   the user, on every device (Settings > Display brings it back)
 */
export default function GettingStarted({
  progress,
  updates,
  onAdded,
  onClose,
  onShowMe,
  onHide,
}) {
  const titleId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const revalidator = useRevalidator();
  const { assistantEnabled, setAssistantOpen, setSnackbar } = use(StateContext);
  const [busy, setBusy] = useState(false);
  // "Hide this" asks first, saying where to bring it back
  const [confirmingHide, setConfirmingHide] = useState(false);
  const canInstall = useInstallPrompt();
  const { steps, doneCount, openStep, phase, nextSteps, openNextStep } = gettingStartedSteps(progress, updates);

  // Adds a starter set, then opens the page to edit it on; the loaders run
  // again, which ticks the step off
  async function addStarter(add, path, nextNote) {
    setBusy(true);
    try {
      await add({ showRows: location.pathname === path });
      onAdded(nextNote);
      await navigate(path);
      revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    } finally {
      setBusy(false);
    }
  }

  // Skips a next step for the household, or brings it back; this tab gets no
  // event for its own change, so it reads the progress again itself
  async function setSkipped(step, skipped) {
    setBusy(true);
    try {
      await fetchWrapper({ method: "PATCH", url: "setup-progress", body: { step, skipped } });
      await revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    } finally {
      setBusy(false);
    }
  }

  // The browser's own prompt; accepted, the step ticks off
  async function install() {
    try {
      await promptInstall();
      revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    }
  }

  // The panel opens and the checklist closes, so the chat has the user's attention
  const openAssistant = () => {
    onClose();
    setAssistantOpen(true);
  };

  // The next steps' own buttons, before Skip
  const nextActions = {
    transactions: assistantEnabled && (
      <Button variant="outlined" size="small" onClick={openAssistant}>
        Import with the assistant
      </Button>
    ),
    install: canInstall && (
      <Button variant="contained" size="small" onClick={install}>
        Install
      </Button>
    ),
  };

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
        {/* The panel's empty chat offers "Set up my budget" first */}
        {assistantEnabled && (
          <Button variant="outlined" size="small" onClick={openAssistant}>
            Set up with the assistant
          </Button>
        )}
      </>
    ),
    // The pay and Got Paid have nothing to add here: Show me is their button
  };

  const setupStepper = (
    <Stepper orientation="vertical" nonLinear activeStep={steps.findIndex((step) => step.id === openStep)}>
      {steps.map((step) => (
        <Step key={step.id} completed={step.done}>
          <StepButton onClick={() => onShowMe(step.id)}>{STEP_TEXT[step.id].title}</StepButton>
          <StepContent>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {step.started ? STEP_TEXT[step.id].startedText : STEP_TEXT[step.id].text}
            </Typography>
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              {/* A started step needs its page, not a starter set */}
              {!step.started && actions[step.id]}
              <Button variant="outlined" size="small" onClick={() => onShowMe(step.id)}>
                Show me
              </Button>
            </Stack>
          </StepContent>
        </Step>
      ))}
    </Stepper>
  );

  // The optional steps in the same Stepper look. Any title starts its tour;
  // the first step neither done nor skipped is open, with its text, its
  // buttons and Skip, so there is one Skip in the checklist. A skipped step
  // greys out under its title with "Skipped" and Undo skip, since it can't open
  const nextStepper = (
    <Stepper
      orientation="vertical"
      nonLinear
      activeStep={nextSteps.findIndex((step) => step.id === openNextStep)}
    >
      {nextSteps.map((step) => {
        const { title, text } = NEXT_STEPS.find((next) => next.id === step.id);
        return (
          <Step key={step.id} completed={step.done}>
            <StepButton
              onClick={() => onShowMe(step.id)}
              optional={
                step.skipped && (
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    Skipped
                  </Typography>
                )
              }
              sx={step.skipped ? { "& .MuiStepLabel-label": { color: "text.disabled" } } : undefined}
            >
              {title}
            </StepButton>
            {step.skipped && (
              <Button
                size="small"
                aria-label={`Undo skipping ${title}`}
                disabled={busy}
                // Under the title, in line with its text
                sx={{ ml: 4.5 }}
                onClick={() => setSkipped(step.id, false)}
              >
                Undo skip
              </Button>
            )}
            <StepContent>
              <Typography variant="body2" sx={{ mb: 1 }}>
                {text}
                {step.id === "install" && !canInstall && INSTALL_ELSEWHERE}
              </Typography>
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                <Button variant="outlined" size="small" onClick={() => onShowMe(step.id)}>
                  Show me
                </Button>
                {nextActions[step.id]}
                <Button
                  size="small"
                  aria-label={`Skip ${title}`}
                  disabled={busy}
                  onClick={() => setSkipped(step.id, true)}
                >
                  Skip
                </Button>
              </Stack>
            </StepContent>
          </Step>
        );
      })}
    </Stepper>
  );

  const hideThis = confirmingHide ? (
    <Stack spacing={1}>
      <Typography variant="body2">
        Hide the checklist on all your devices? You can bring it back in Settings › Display and updates.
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
  );

  const closeButton = (
    <IconButton aria-label="Close getting started" size="small" edge="end" onClick={onClose}>
      <Close fontSize="small" />
    </IconButton>
  );

  if (phase === "setup")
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
          {closeButton}
        </Stack>
        {setupStepper}
        {hideThis}
      </Stack>
    );

  // Set up: the optional steps (also once each is done or skipped, while the
  // checklist stays open)
  return (
    <Stack role="dialog" aria-labelledby={titleId} spacing={1.5} sx={{ p: 2 }}>
      <Stack direction="row" sx={{ alignItems: "flex-start" }}>
        <Stack sx={{ flexGrow: 1 }}>
          <Typography id={titleId} variant="subtitle1" component="h2">
            You&apos;re set up 🎉
          </Typography>
          <Typography variant="body2" sx={{ color: "text.secondary" }}>
            Your envelopes are filled. Here&apos;s what people usually do next.
          </Typography>
        </Stack>
        {closeButton}
      </Stack>
      <Typography variant="subtitle2" component="h3">
        Optional steps
      </Typography>
      {nextStepper}
      {confirmingHide ? (
        hideThis
      ) : (
        <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
          <Stack sx={{ flexGrow: 1 }}>{hideThis}</Stack>
          <Button variant="contained" size="small" onClick={onClose}>
            Done for now
          </Button>
        </Stack>
      )}
    </Stack>
  );
}
