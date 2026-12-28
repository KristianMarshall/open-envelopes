// The getting-started checklist, opened from the button in the bottom-right
// corner (GettingStartedFab.jsx). Its steps tick themselves off from the data
// (gettingStartedSteps.js). It links to no page: a click on any step's title,
// done or not, starts that step's tour (onShowMe, tour.js), which closes the
// checklist, so each title says "Show me" at its end (StepTitle). First the
// five setup steps in a Stepper, the first one not done
// open with its text, Show me and, for the envelopes step, a starter set
// (starterSets.js). Once they are done it says "You're set up" and lists the
// optional next steps in the same Stepper, under a collapsed "Setup steps"
// row that opens the five again, for a refresher. In
// it, a title starts its tour, the first
// step neither done nor crossed off is open with its text and buttons, and
// each step's circle is a checkbox that crosses it off for the household
// (PATCH /api/setup-progress) or brings it back (CrossOff.jsx). The install
// step's button is the browser's own prompt (installPrompt.js).
import { ChevronRight, Close, ExpandMore } from "@mui/icons-material";
import {
  Box,
  Button,
  Collapse,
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
import { CrossedOut, CrossOffBox } from "./CrossOff";
import { gettingStartedSteps, NEXT_STEPS } from "./gettingStartedSteps";
import { promptInstall, useInstallPrompt } from "./installPrompt";
import { addStarterEnvelopes } from "./starterSets";

/**
 * A step's title as a button that looks like one: "Show me" and an arrow at
 * its end, and a background on hover. The open step has its Show me below
 * the text instead (`open`).
 */
function StepTitle({ open, children, sx, ...props }) {
  return (
    <StepButton
      {...props}
      sx={{
        borderRadius: 1,
        "&:hover": { bgcolor: "action.hover" },
        // As wide as the button, so its Show me is at the end
        "& .MuiStepLabel-root": { width: "100%" },
        // Nothing is greyed: every title reads as text
        "& .MuiStepLabel-label": { color: "text.primary" },
        ...sx,
      }}
    >
      <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <span>{children}</span>
        {!open && (
          <Box
            component="span"
            aria-hidden
            sx={{
              ml: "auto",
              display: "flex",
              alignItems: "center",
              flexShrink: 0,
              color: "primary.main",
            }}
          >
            Show me
            <ChevronRight fontSize="small" />
          </Box>
        )}
      </Box>
    </StepButton>
  );
}

const BUDGET_PATH = "/settings/budget";

// Each setup step's title and its line of text
const STEP_TEXT = {
  accounts: {
    title: "Add your first account",
    text: "Add your first account with today's balance.",
    // Its account exists, but has no money in it yet
    startedText:
      "Your account is in. Type its balance today in Starting Balance; that money goes to Available to Budget.",
  },
  pay: {
    title: "Set your pay",
    text: "Your average paycheque and how often it comes, in Budget Config: what you have to budget each month.",
  },
  envelopes: {
    title: "Set up your envelopes",
    text: "Envelopes are where your money goes; To Allocate in Budget shows what's left to give them. Start from a list to edit, or build your own.",
    // Its envelopes exist, but fewer than three have an amount (the starter ones are $0)
    startedText:
      "Give your envelopes their amounts in the Budget column, at least three to go on; To Allocate in Budget shows what's left. Rename, hide or delete the ones you don't need.",
  },
  gotPaid: {
    title: "Fill your envelopes",
    text: "Got Paid on Envelope Transfer gives every envelope its share of one paycheque. The rest stays in Available to Budget.",
  },
  transactions: {
    title: "Add your first transaction",
    text: "Record something you spent, or drop your bank's CSV file on the page, so each envelope shows what's left.",
  },
};

// What to do with the starter envelopes once they are in, said in a snackbar
// (the step then says it too, with `startedText`)
const ENVELOPES_NOTE =
  "Added the starter envelopes at $0. Give each one its amount in the Budget column.";

// The install step's line when the browser didn't offer its prompt
const INSTALL_ELSEWHERE = ' Look for "Install app" or "Add to Home screen" in your browser\'s menu.';

/**
 * @param {object} props
 * @param {object} props.progress - GET /api/setup-progress's answer
 * @param {object} props.updates - GET /api/updates's answer (the updates
 *   step shows while the updater reports)
 * @param {object} props.user - GET /api/user's answer (the colours step is
 *   done once the user chose one)
 * @param {(note: string) => void} props.onAdded - the starter envelopes went
 *   in, with what to do next
 * @param {() => void} props.onClose
 * @param {(stepId: string) => void} props.onShowMe - starts the step's tour
 * @param {() => void} props.onHide - "Hide this", once confirmed: hidden for
 *   the user, on every device (Settings > Display brings it back)
 */
export default function GettingStarted({
  progress,
  updates,
  user,
  onAdded,
  onClose,
  onShowMe,
  onHide,
}) {
  const titleId = useId();
  const setupStepsId = useId();
  const navigate = useNavigate();
  const location = useLocation();
  const revalidator = useRevalidator();
  const { assistantEnabled, setAssistantOpen, setSnackbar } = use(StateContext);
  const [busy, setBusy] = useState(false);
  // "Hide this" asks first, saying where to bring it back
  const [confirmingHide, setConfirmingHide] = useState(false);
  // Once set up, the setup steps again (collapsed at first)
  const [showSetupSteps, setShowSetupSteps] = useState(false);
  const canInstall = useInstallPrompt();
  const { steps, doneCount, openStep, phase, nextSteps, openNextStep } = gettingStartedSteps(
    progress,
    updates,
    user,
    assistantEnabled,
  );

  // Adds the starter envelopes, then opens Budget Config to edit them; the
  // loaders run again, which ticks the step off
  async function addStarterEnvelopeSet() {
    setBusy(true);
    try {
      await addStarterEnvelopes({ showRows: location.pathname === BUDGET_PATH });
      onAdded(ENVELOPES_NOTE);
      await navigate(BUDGET_PATH);
      revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
    } finally {
      setBusy(false);
    }
  }

  // Crosses a next step off for the household, or brings it back; this tab
  // gets no event for its own change, so it reads the progress again itself
  async function setSkipped(step, skipped) {
    try {
      await fetchWrapper({ method: "PATCH", url: "setup-progress", body: { step, skipped } });
      await revalidator.revalidate();
    } catch (error) {
      setSnackbar({ severity: "error", children: error.message });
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

  // The next steps' own buttons
  const nextActions = {
    install: canInstall && (
      <Button variant="contained" size="small" onClick={install}>
        Install
      </Button>
    ),
  };

  const actions = {
    envelopes: (
      <>
        <Button
          variant="outlined"
          size="small"
          disabled={busy}
          onClick={addStarterEnvelopeSet}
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
    transactions: assistantEnabled && (
      <Button variant="outlined" size="small" onClick={openAssistant}>
        Import with the assistant
      </Button>
    ),
    // The accounts, pay and Got Paid have nothing to add here: Show me is their button
  };

  const setupStepper = (
    <Stepper orientation="vertical" nonLinear activeStep={steps.findIndex((step) => step.id === openStep)}>
      {steps.map((step) => (
        <Step key={step.id} completed={step.done}>
          <StepTitle open={step.id === openStep} onClick={() => onShowMe(step.id)}>
            {STEP_TEXT[step.id].title}
          </StepTitle>
          <StepContent>
            <Typography variant="body2" sx={{ mb: 1 }}>
              {step.started ? STEP_TEXT[step.id].startedText : STEP_TEXT[step.id].text}
            </Typography>
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button variant="contained" size="small" onClick={() => onShowMe(step.id)}>
                Show me
              </Button>
              {/* A started step needs its page, not a starter set */}
              {!step.started && actions[step.id]}
            </Stack>
          </StepContent>
        </Step>
      ))}
    </Stepper>
  );

  // Once set up: the setup steps, all done, for a refresher
  const doneSetupStepper = (
    <Stepper orientation="vertical" nonLinear>
      {steps.map((step) => (
        <Step key={step.id} completed={step.done}>
          <StepTitle onClick={() => onShowMe(step.id)}>{STEP_TEXT[step.id].title}</StepTitle>
        </Step>
      ))}
    </Stepper>
  );

  // The optional steps in the same Stepper look. Any title starts its tour;
  // the first step neither done nor crossed off is open, with its text and
  // buttons. Each step's circle is a checkbox that crosses it off (or brings
  // it back); a done step's tick can't be clicked. The title's button has an
  // empty icon spot that the checkbox sits over, since a checkbox can't be
  // inside a button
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
            {/* The checkbox sits over the title's icon spot: MUI puts the
                step's connector above this row, so it is positioned within it */}
            <Box sx={{ position: "relative" }}>
              <CrossOffBox
                title={title}
                done={step.done}
                crossedOff={step.skipped}
                onChange={(crossedOff) => setSkipped(step.id, crossedOff)}
              />
              <StepTitle
                open={step.id === openNextStep}
                onClick={() => onShowMe(step.id)}
                icon={<Box sx={{ width: 24, height: 24 }} />}
              >
                <CrossedOut crossedOff={step.done || step.skipped}>{title}</CrossedOut>
              </StepTitle>
            </Box>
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
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {doneCount === 0 ? "Start with step 1" : `Next is step ${steps.findIndex((step) => step.id === openStep) + 1}`}
          : choose <strong>Show me</strong> and we&apos;ll do it together.
        </Typography>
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
            Your money is in its envelopes. Add your other accounts and amounts whenever you like. Here&apos;s what people usually do next.
          </Typography>
        </Stack>
        {closeButton}
      </Stack>
      <Box>
        <Button
          fullWidth
          variant="outlined"
          color="inherit"
          aria-expanded={showSetupSteps}
          aria-controls={setupStepsId}
          onClick={() => setShowSetupSteps(!showSetupSteps)}
          endIcon={
            <ExpandMore
              sx={{
                transform: showSetupSteps ? "rotate(180deg)" : "none",
                transition: (theme) => theme.transitions.create("transform"),
              }}
            />
          }
          sx={{
            typography: "body2",
            textTransform: "none",
            justifyContent: "space-between",
            borderColor: "divider",
          }}
        >
          Setup steps ✓ {doneCount} of {steps.length}
        </Button>
        <Collapse in={showSetupSteps} id={setupStepsId} unmountOnExit>
          <Box sx={{ pt: 1 }}>{doneSetupStepper}</Box>
        </Collapse>
      </Box>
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
