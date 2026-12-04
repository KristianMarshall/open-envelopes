// The getting-started checklist, opened from the button in the bottom-right
// corner (GettingStartedFab.jsx). Its steps tick themselves off from the data
// (gettingStartedSteps.js), the first one not done open with its text and
// buttons. First the four setup steps: under every step's title, where it is
// done ("Settings › Accounts") links there, and the accounts and envelopes
// steps can add a starter set (starterSets.js). Once they are done it says
// "You're set up", folds them into one line and lists the optional next
// steps, in any order (a click on a title opens it), each with a button to
// its page and Skip (PATCH /api/setup-progress, the household's); a skipped
// step greys out and, opened, has Undo. The install
// step's button is the browser's own prompt (installPrompt.js).
import { Close, ExpandLess, ExpandMore } from "@mui/icons-material";
import {
  Button,
  Collapse,
  IconButton,
  Link,
  Stack,
  Step,
  StepButton,
  StepContent,
  StepLabel,
  Stepper,
  Typography,
} from "@mui/material";
import { use, useId, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate, useRevalidator } from "react-router";
import { StateContext } from "../../Context";
import { routes } from "../../Routes/routes";
import { fetchWrapper } from "../../utils/api";
import { gettingStartedSteps, NEXT_STEPS } from "./gettingStartedSteps";
import { promptInstall, useInstallPrompt } from "./installPrompt";
import { addStarterAccounts, addStarterEnvelopes } from "./starterSets";
import { hasTour } from "./tours";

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

// The install step's line when the browser didn't offer its prompt
const INSTALL_ELSEWHERE = ' Look for "Install app" or "Add to Home screen" in your browser\'s menu.';

/**
 * @param {object} props
 * @param {object} props.progress - GET /api/setup-progress's answer
 * @param {object} props.updates - GET /api/updates's answer (the updates
 *   step shows while the updater reports)
 * @param {(note: string) => void} props.onAdded - a starter set went in, with
 *   what to do next
 * @param {() => void} props.onFollow - a link or the assistant is being opened
 * @param {() => void} props.onClose
 * @param {(stepId: string) => void} props.onShowMe - starts the step's tour
 * @param {() => void} props.onHide - "Hide this", once confirmed: hidden for
 *   the user, on every device (Settings > Display brings it back)
 */
export default function GettingStarted({
  progress,
  updates,
  onAdded,
  onFollow,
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
  // Once set up, the setup steps fold into one line that opens them
  const [setupOpen, setSetupOpen] = useState(false);
  const canInstall = useInstallPrompt();
  const { steps, doneCount, openStep, phase, nextSteps, openNextStep } = gettingStartedSteps(
    progress,
    updates,
  );
  // The optional step the user opened by its title (null: they closed it);
  // until then the first one neither done nor skipped is open
  const [chosenStep, setChosenStep] = useState();
  const shownNextStep = chosenStep === undefined ? openNextStep : chosenStep;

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
        {/* The panel's empty chat offers "Set up my budget" first */}
        {assistantEnabled && (
          <Button variant="outlined" size="small" onClick={openAssistant}>
            Set up with the assistant
          </Button>
        )}
        {linkButton(BUDGET_PATH, "Start from scratch")}
      </>
    ),
    // The pay and Got Paid have nothing to add here: their place's link
    // under the title opens the page
  };

  // The next steps' own buttons, after the one that opens their page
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

  // A starter set (until the step has begun) or a tour
  const hasButtons = (step) => (actions[step.id] && !step.started) || hasTour(step.id);

  const setupStepper = (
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
            <Typography variant="body2" sx={{ mb: hasButtons(step) ? 1 : 0 }}>
              {step.started ? STEP_TEXT[step.id].startedText : STEP_TEXT[step.id].text}
            </Typography>
            {hasButtons(step) && (
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                {/* A started step needs the page, not a starter set */}
                {!step.started && actions[step.id]}
                {hasTour(step.id) && (
                  <Button variant="outlined" size="small" onClick={() => onShowMe(step.id)}>
                    Show me
                  </Button>
                )}
              </Stack>
            )}
          </StepContent>
        </Step>
      ))}
    </Stepper>
  );

  // The optional steps can be done in any order: a click on a title opens
  // that step (and on the open one closes it). One step is open at a time,
  // so its Skip or Undo is the only one in the checklist
  const nextStepper = (
    <Stepper
      orientation="vertical"
      nonLinear
      activeStep={nextSteps.findIndex((step) => step.id === shownNextStep)}
    >
      {nextSteps.map((step) => {
        const { title, text, link } = NEXT_STEPS.find((next) => next.id === step.id);
        return (
          <Step key={step.id} completed={step.done}>
            <StepButton
              aria-expanded={step.id === shownNextStep}
              onClick={() => setChosenStep(step.id === shownNextStep ? null : step.id)}
              optional={
                step.skipped && (
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    Skipped
                  </Typography>
                )
              }
              // A skipped step greys out, but can still be opened
              sx={step.skipped ? { "& .MuiStepLabel-label": { color: "text.disabled" } } : undefined}
            >
              {title}
            </StepButton>
            <StepContent>
              <Typography variant="body2" sx={{ mb: 1 }}>
                {text}
                {step.id === "install" && !canInstall && INSTALL_ELSEWHERE}
              </Typography>
              <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
                {link && linkButton(link.path, link.label, "contained")}
                {nextActions[step.id]}
                {step.skipped ? (
                  <Button
                    size="small"
                    aria-label={`Undo skipping ${title}`}
                    disabled={busy}
                    onClick={() => setSkipped(step.id, false)}
                  >
                    Undo skip
                  </Button>
                ) : (
                  !step.done && (
                    <Button
                      size="small"
                      disabled={busy}
                      onClick={async () => {
                        await setSkipped(step.id, true);
                        // On to the next step left
                        setChosenStep(undefined);
                      }}
                    >
                      Skip
                    </Button>
                  )
                )}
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
      <Stack>
        <Button
          size="small"
          color="inherit"
          aria-expanded={setupOpen}
          endIcon={setupOpen ? <ExpandLess /> : <ExpandMore />}
          onClick={() => setSetupOpen(!setupOpen)}
          // A line of the checklist rather than an action: as written
          sx={{ alignSelf: "flex-start", textTransform: "none" }}
        >
          Setup · {doneCount} of {steps.length} done
        </Button>
        <Collapse in={setupOpen} unmountOnExit>
          {setupStepper}
        </Collapse>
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
