// Which getting-started steps are done, which one is open and whether the
// getting-started button shows. Pure: GettingStartedFab, GettingStarted and
// Settings > Display's GettingStartedSection read it with the main layout
// loader's `setupProgress` (GET /api/setup-progress, null when it couldn't be
// read) and `updates` (GET /api/updates).
//
// Two phases: the four setup steps, then, once they are done, the optional
// next steps, which the household can skip (`setupProgress.skipped`). The
// checklist is finished once every next step shown is done or skipped.

// In the checklist's order, each with the progress field that ticks it and,
// for the steps a starter set can begin, the one that says it has begun (the
// starter accounts and envelopes are $0: the step is done once there is
// money or an amount in them). The pay comes before the envelopes: it sets
// what there is to budget ("To Allocate in Budget"), which the envelopes'
// amounts then count down
export const STEPS = [
  { id: "accounts", doneWhen: "hasBalance", startedWhen: "hasAccount" },
  { id: "pay", doneWhen: "hasPay" },
  { id: "envelopes", doneWhen: "hasBudgets", startedWhen: "hasEnvelopes" },
  { id: "gotPaid", doneWhen: "hasGotPaid" },
];

// The optional steps once setup is done, in the checklist's order: what ticks
// each one off, its title and text, and the page its button opens (`link`;
// the install step's button is the browser's prompt, GettingStarted.jsx).
// `isDone` reads the progress, except for the updates step, which is
// done once automatic updates are on; `onlyWithUpdater` steps show only while
// the install's updater reports (`updates.autoUpdate` isn't null)
export const NEXT_STEPS = [
  {
    id: "transactions",
    isDone: (progress) => progress?.hasTransactions,
    title: "Add your transactions",
    text: "Record what you spend, or drop a CSV file from your bank on the page, so each envelope shows what's left.",
    link: { label: "Open Transactions", path: "/transactions" },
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
    link: { label: "Open Net Worth", path: "/networth" },
  },
  {
    id: "portfolio",
    isDone: (progress) => progress?.hasPortfolio,
    title: "Track your investments",
    text: "Add an investment account and its trades; the Portfolio values them from daily prices.",
    link: { label: "Add an investment account", path: "/settings/accounts" },
  },
  {
    id: "invite",
    isDone: (progress) => progress?.hasHousehold,
    title: "Invite someone",
    text: "Share the budget with someone in your household; they get their own passkey.",
    link: { label: "Open Users", path: "/settings/users" },
  },
  {
    id: "updates",
    isDone: (_progress, updates) => updates?.autoUpdate?.enabled,
    onlyWithUpdater: true,
    title: "Turn on automatic updates",
    text: "New versions install overnight, after a backup, and roll back if they don't start.",
    link: { label: "Open Display and updates", path: "/settings/display" },
  },
];

/**
 * @param {object | null} progress - GET /api/setup-progress's answer; fields
 *   an older backend doesn't send count as false, `skipped` as none
 * @param {object | null} [updates] - GET /api/updates's answer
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
export function gettingStartedSteps(progress, updates) {
  const steps = STEPS.map(({ id, doneWhen, startedWhen }) => {
    const done = Boolean(progress?.[doneWhen]);
    return { id, done, started: !done && Boolean(startedWhen && progress?.[startedWhen]) };
  });
  const openStep = steps.find((step) => !step.done)?.id ?? null;
  const doneCount = steps.filter((step) => step.done).length;
  const allDone = openStep === null;

  const skippedIds = Array.isArray(progress?.skipped) ? progress.skipped : [];
  const nextSteps = NEXT_STEPS.filter(
    (step) => !step.onlyWithUpdater || (updates?.autoUpdate ?? null) !== null,
  ).map(({ id, isDone }) => {
    const done = Boolean(isDone(progress, updates));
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
 * neither done nor skipped), unless the user hid the checklist on this
 * device. While the checklist is open it stays, so its last step's "You're
 * set up" can be read and closed.
 */
export function showsGettingStarted(progress, { hidden, open, updates }) {
  if (!progress || hidden) return false;
  return open || gettingStartedSteps(progress, updates).phase !== "finished";
}

/**
 * Whether the checklist opens by itself: the first time it shows on this
 * device, during setup. A budget already set up only gets the button.
 */
export const opensByItself = (progress, { hidden, openedBefore }) =>
  !openedBefore &&
  Boolean(progress) &&
  !hidden &&
  gettingStartedSteps(progress).phase === "setup";
