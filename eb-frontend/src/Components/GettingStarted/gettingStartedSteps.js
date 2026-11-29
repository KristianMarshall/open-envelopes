// Which getting-started steps are done, which one is open and whether the
// getting-started button shows. Pure: GettingStartedFab and GettingStarted read it with
// the main layout loader's `setupProgress` (GET /api/setup-progress, null
// when it couldn't be read).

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

/**
 * @returns {{ steps: { id: string, done: boolean, started: boolean }[],
 *   doneCount: number, openStep: string | null, allDone: boolean }}
 *   `started`: its accounts or envelopes exist but it isn't done (the
 *   checklist then says what's left instead of offering a starter set);
 *   `openStep` is the first step not done yet, null once every one is
 */
export function gettingStartedSteps(progress) {
  const steps = STEPS.map(({ id, doneWhen, startedWhen }) => {
    const done = Boolean(progress?.[doneWhen]);
    return { id, done, started: !done && Boolean(startedWhen && progress?.[startedWhen]) };
  });
  const openStep = steps.find((step) => !step.done)?.id ?? null;
  return {
    steps,
    doneCount: steps.filter((step) => step.done).length,
    openStep,
    allDone: openStep === null,
  };
}

/**
 * Whether the button shows: while a step is left, unless the user hid the
 * checklist on this device. While the checklist is open it stays, so the
 * last step's "You're set up" can be read and closed.
 */
export function showsGettingStarted(progress, { hidden, open }) {
  if (!progress || hidden) return false;
  return open || !gettingStartedSteps(progress).allDone;
}

/** Whether the checklist opens by itself: the first time it shows on this device. */
export const opensByItself = (progress, { hidden, openedBefore }) =>
  !openedBefore && showsGettingStarted(progress, { hidden, open: false });
