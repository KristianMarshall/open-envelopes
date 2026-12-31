// Which getting-started steps are done, which one is open and whether the
// getting-started button shows. Pure: GettingStartedFab, GettingStarted and
// Settings > Display's GettingStartedSection read it with the main layout
// loader's `setupProgress` (GET /api/setup-progress, null when it couldn't be
// read) and `updates` (GET /api/updates).
//
// Two phases: the five setup steps, then, once they are done, the optional
// next steps, which the household can cross off (`setupProgress.skipped`). The
// checklist is finished once every next step shown is done or crossed off.

// In the checklist's order, each with the progress field that ticks it and,
// for the steps that can begin before they are done (an account or the
// starter envelopes at $0: the step is done once there is money or an amount
// in them). The pay comes before the envelopes: it sets
// what there is to budget ("To Allocate in Budget"), which the envelopes'
// amounts then count down. The first transaction comes last: it needs an
// account and an envelope to put it in
export const STEPS = [
  { id: "accounts", doneWhen: "hasBalance", startedWhen: "hasAccount" },
  { id: "pay", doneWhen: "hasPay" },
  { id: "envelopes", doneWhen: "hasBudgets", startedWhen: "hasEnvelopes" },
  { id: "gotPaid", doneWhen: "hasGotPaid" },
  { id: "transactions", doneWhen: "hasTransactions" },
];

// Whether the user has chosen any colour (GET /api/user answers the row in a
// list; gettingStartedFlags.js reads it the same way but imports the API,
// which this pure module can't)
const hasChosenColours = (user) =>
  ["userThemeAccent", "userThemePanels", "userThemeTopBar"].some(
    (column) => (Array.isArray(user) ? user[0] : user)?.[column] != null,
  );

// The optional steps once setup is done, in the checklist's order: what ticks
// each one off, its title and one line of text (the install
// step's button is the browser's prompt, GettingStarted.jsx).
// `isDone` reads the progress, except for the theme step, which is done once
// the user has chosen a colour (their row), and the updates step, which is
// done once automatic updates are on; `onlyWithUpdater` steps show only while
// the install's updater reports (`updates.autoUpdate` isn't null), and
// `onlyWithAssistant` ones while the assistant is on
export const NEXT_STEPS = [
  {
    id: "assistant",
    isDone: (progress) => progress?.hasAskedAssistant,
    onlyWithAssistant: true,
    title: "Meet the assistant",
    text: "Ask it to do things in your budget for you. It shows you each change first.",
  },
  {
    id: "checkAccount",
    isDone: (progress) => progress?.hasCheckedAccount,
    title: "Check an account",
    text: "Compare it with your bank, so your envelopes stay right.",
  },
  {
    id: "theme",
    isDone: (_progress, _updates, user) => hasChosenColours(user),
    title: "Make it yours",
    text: "Pick your colours in Settings › Display and updates.",
  },
  {
    id: "install",
    isDone: (progress) => progress?.appInstalled,
    title: "Install the app",
    text: "Add it to your phone's home screen and desktop, so it opens like an app.",
  },
  {
    id: "netWorth",
    isDone: (progress) => progress?.hasNetWorth,
    title: "Track your net worth",
    text: "Add what you own and owe each month, and see it over time.",
  },
  {
    id: "portfolio",
    isDone: (progress) => progress?.hasPortfolio,
    title: "Track your investments",
    text: "Add an investment account and its trades; the Portfolio values them from daily prices.",
  },
  {
    id: "invite",
    isDone: (progress) => progress?.hasHousehold || progress?.inviteToured,
    title: "Invite someone",
    text: "Share the budget with someone in your household; the link gives them their own account.",
  },
  {
    id: "updates",
    isDone: (_progress, updates) => updates?.autoUpdate?.enabled,
    onlyWithUpdater: true,
    title: "Turn on automatic updates",
    text: "New versions install overnight, after a backup, and roll back if they don't start.",
  },
];

/**
 * @param {object | null} progress - GET /api/setup-progress's answer; fields
 *   an older backend doesn't send count as false, `skipped` as none
 * @param {object | null} [updates] - GET /api/updates's answer
 * @param {object | null} [user] - GET /api/user's answer (the theme step
 *   reads the user's colours from it)
 * @returns {{ steps: { id: string, done: boolean, started: boolean }[],
 *   doneCount: number, openStep: string | null, allDone: boolean,
 *   phase: "setup" | "next" | "finished",
 *   nextSteps: { id: string, done: boolean, skipped: boolean }[],
 *   nextDoneCount: number, openNextStep: string | null,
 *   button: { label: string, done: number, total: number } }}
 *   `steps` are the setup steps: `started` means its accounts or envelopes
 *   exist but it isn't done (the checklist then says what's left instead of
 *   offering a starter set); `openStep` is the first not done yet, null once
 *   every one is (`allDone`). `nextSteps` are the next steps shown, a done
 *   step never counting as skipped; `nextDoneCount` counts the done ones (a
 *   tick the button pulses for) and `openNextStep` is the first neither done
 *   nor skipped. `button` is what the button counts: the setup steps done,
 *   then the next steps done or skipped
 */
export function gettingStartedSteps(progress, updates, user, assistantEnabled) {
  const steps = STEPS.map(({ id, doneWhen, startedWhen }) => {
    const done = Boolean(progress?.[doneWhen]);
    return { id, done, started: !done && Boolean(startedWhen && progress?.[startedWhen]) };
  });
  const openStep = steps.find((step) => !step.done)?.id ?? null;
  const doneCount = steps.filter((step) => step.done).length;
  const allDone = openStep === null;

  const skippedIds = Array.isArray(progress?.skipped) ? progress.skipped : [];
  const nextSteps = NEXT_STEPS.filter(
    (step) =>
      (!step.onlyWithUpdater || (updates?.autoUpdate ?? null) !== null) &&
      (!step.onlyWithAssistant || assistantEnabled),
  ).map(({ id, isDone }) => {
    const done = Boolean(isDone(progress, updates, user));
    return { id, done, skipped: !done && skippedIds.includes(id) };
  });
  const nextLeft = nextSteps.filter((step) => !step.done && !step.skipped);
  const phase = !allDone ? "setup" : nextLeft.length > 0 ? "next" : "finished";

  return {
    steps,
    doneCount,
    openStep,
    allDone,
    phase,
    nextSteps,
    nextDoneCount: nextSteps.filter((step) => step.done).length,
    openNextStep: nextLeft[0]?.id ?? null,
    button:
      phase === "setup"
        ? { label: "Getting started", done: doneCount, total: steps.length }
        : {
            label: "Optional steps",
            done: nextSteps.length - nextLeft.length,
            total: nextSteps.length,
          },
  };
}

/**
 * Whether the button shows: while a setup step or a next step is left (one
 * neither done nor crossed off), unless the user hid the checklist. While the checklist is open it stays, so its last step's "You're
 * set up" can be read and closed.
 */
export function showsGettingStarted(progress, { hidden, open, updates, user, assistantEnabled }) {
  if (!progress || hidden) return false;
  return open || gettingStartedSteps(progress, updates, user, assistantEnabled).phase !== "finished";
}
