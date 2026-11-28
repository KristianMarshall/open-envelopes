// Which getting-started steps are done, which one is open and whether the top
// bar's "?" shows. Pure: GettingStartedButton and GettingStarted read it with
// the main layout loader's `setupProgress` (GET /api/setup-progress, null
// when it couldn't be read).

// In the checklist's order, each with the progress field that ticks it. The
// pay comes before the envelopes: it sets what there is to budget ("To
// Allocate in Budget"), which the envelopes' amounts then count down
export const STEPS = [
  { id: "accounts", doneWhen: "hasAccount" },
  { id: "pay", doneWhen: "hasPay" },
  { id: "envelopes", doneWhen: "hasEnvelopes" },
  { id: "gotPaid", doneWhen: "hasGotPaid" },
];

/**
 * @returns {{ steps: { id: string, done: boolean }[], doneCount: number,
 *   openStep: string | null, allDone: boolean }} `openStep` is the first step
 *   not done yet, null once every one is
 */
export function gettingStartedSteps(progress) {
  const steps = STEPS.map(({ id, doneWhen }) => ({
    id,
    done: Boolean(progress?.[doneWhen]),
  }));
  const openStep = steps.find((step) => !step.done)?.id ?? null;
  return {
    steps,
    doneCount: steps.filter((step) => step.done).length,
    openStep,
    allDone: openStep === null,
  };
}

/**
 * Whether the "?" shows: while a step is left, unless the user hid the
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
