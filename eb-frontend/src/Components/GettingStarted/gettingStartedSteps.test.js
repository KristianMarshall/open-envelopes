import { describe, expect, test } from "vitest";
import { gettingStartedSteps, showsGettingStarted } from "./gettingStartedSteps";

const progress = (done = {}) => ({
  hasAccount: false,
  hasBalance: false,
  hasEnvelopes: false,
  hasBudgets: false,
  hasPay: false,
  hasGotPaid: false,
  hasTransactions: false,
  ...done,
});
const SET_UP = progress({
  hasAccount: true,
  hasBalance: true,
  hasEnvelopes: true,
  hasBudgets: true,
  hasPay: true,
  hasGotPaid: true,
  hasTransactions: true,
});
// GET /api/user's answer: a user who chose a colour, and one who never did
const COLOURED = [{ userThemeAccent: "teal", userThemePanels: null, userThemeTopBar: null }];
const UNCOLOURED = [{ userThemeAccent: null, userThemePanels: null, userThemeTopBar: null }];

describe("gettingStartedSteps", () => {
  test("a new budget opens on the accounts step with none done", () => {
    expect(gettingStartedSteps(progress())).toMatchObject({
      steps: [
        { id: "accounts", done: false, started: false },
        { id: "pay", done: false, started: false },
        { id: "envelopes", done: false, started: false },
        { id: "gotPaid", done: false, started: false },
        { id: "transactions", done: false, started: false },
      ],
      doneCount: 0,
      openStep: "accounts",
      allDone: false,
      phase: "setup",
      button: { label: "Getting started", done: 0, total: 5 },
    });
  });

  test("the open step is the first one not done, even when a later one is", () => {
    const state = gettingStartedSteps(progress({ hasAccount: true, hasBalance: true, hasBudgets: true }));
    expect(state.openStep).toBe("pay");
    expect(state.doneCount).toBe(2);
  });

  test("an account or starter envelopes at $0 start their steps but don't finish them", () => {
    const state = gettingStartedSteps(progress({ hasAccount: true, hasEnvelopes: true }));
    expect(state.steps.find((step) => step.id === "accounts")).toEqual({ id: "accounts", done: false, started: true });
    expect(state.steps.find((step) => step.id === "envelopes")).toEqual({ id: "envelopes", done: false, started: true });
    expect(state).toMatchObject({ doneCount: 0, openStep: "accounts" });
  });

  test("a step with money or amounts in it is done, not started", () => {
    const state = gettingStartedSteps(
      progress({ hasAccount: true, hasBalance: true, hasEnvelopes: true, hasBudgets: true }),
    );
    expect(state.steps.filter((step) => step.started)).toEqual([]);
    expect(state.doneCount).toBe(2);
  });

  test("with every step done nothing is open", () => {
    expect(gettingStartedSteps(SET_UP)).toMatchObject({ doneCount: 5, openStep: null, allDone: true });
  });

  test("the first transaction is step 5, after Got Paid, done on hasTransactions", () => {
    const { steps, openStep, phase } = gettingStartedSteps({ ...SET_UP, hasTransactions: false });
    expect(steps.at(-1)).toEqual({ id: "transactions", done: false, started: false });
    expect(openStep).toBe("transactions");
    expect(phase).toBe("setup");
  });
});

// The setup is done; `next` sets the next steps' fields
const setUp = (next = {}) => ({
  ...SET_UP,
  hasCheckedAccount: false,
  hasNetWorth: false,
  hasPortfolio: false,
  hasHousehold: false,
  appInstalled: false,
  inviteToured: false,
  skipped: [],
  ...next,
});
// GET /api/updates while the updater reports, and while it doesn't
const REPORTING = { autoUpdate: { enabled: false, running: "2.33.0", last: null } };
const NOT_REPORTING = { autoUpdate: null };
const ids = (steps) => steps.map((step) => step.id);

describe("the next steps", () => {
  test("open once setup is done, six of them while the updater doesn't report", () => {
    const state = gettingStartedSteps(setUp(), NOT_REPORTING, UNCOLOURED);
    expect(state.phase).toBe("next");
    expect(ids(state.nextSteps)).toEqual(["checkAccount", "theme", "install", "netWorth", "portfolio", "invite"]);
    expect(state.openNextStep).toBe("checkAccount");
    expect(state.button).toEqual({ label: "Optional steps", done: 0, total: 6 });
  });

  test("the updates step shows only while the updater reports, and is done once updates are on", () => {
    expect(ids(gettingStartedSteps(setUp(), REPORTING).nextSteps)).toContain("updates");
    expect(ids(gettingStartedSteps(setUp(), undefined).nextSteps)).not.toContain("updates");
    const on = { autoUpdate: { ...REPORTING.autoUpdate, enabled: true } };
    expect(gettingStartedSteps(setUp(), on).nextSteps.at(-1)).toEqual({ id: "updates", done: true, skipped: false });
    expect(gettingStartedSteps(setUp(), on).button).toEqual({ label: "Optional steps", done: 1, total: 7 });
  });

  test("the assistant's step comes first while the assistant is on, and is done once anyone has chatted with it", () => {
    const steps = (next, assistantEnabled) =>
      gettingStartedSteps(setUp(next), NOT_REPORTING, UNCOLOURED, assistantEnabled).nextSteps;
    expect(steps({}, true)[0]).toEqual({ id: "assistant", done: false, skipped: false });
    expect(steps({ hasAskedAssistant: true }, true)[0]).toEqual({ id: "assistant", done: true, skipped: false });
    expect(ids(steps({}, false))).not.toContain("assistant");
  });

  test("a skipped step counts for the button and isn't open; a done one is never skipped", () => {
    const state = gettingStartedSteps(setUp({ hasCheckedAccount: true, skipped: ["theme", "install"] }), NOT_REPORTING, COLOURED);
    expect(state.nextSteps.slice(0, 3)).toEqual([
      { id: "checkAccount", done: true, skipped: false },
      { id: "theme", done: true, skipped: false },
      { id: "install", done: false, skipped: true },
    ]);
    expect(state.openNextStep).toBe("netWorth");
    expect(state.nextDoneCount).toBe(2);
    expect(state.button).toEqual({ label: "Optional steps", done: 3, total: 6 });
  });

  test("finished once every step shown is done or skipped; a skipped step that isn't shown doesn't count", () => {
    const allSkipped = setUp({ skipped: ["checkAccount", "theme", "netWorth", "portfolio", "invite", "install"] });
    expect(gettingStartedSteps(allSkipped, NOT_REPORTING)).toMatchObject({ phase: "finished", openNextStep: null });
    // The updates step shows again: one is left
    expect(gettingStartedSteps(allSkipped, REPORTING).phase).toBe("next");
    expect(
      gettingStartedSteps(
        setUp({ hasCheckedAccount: true, hasNetWorth: true, hasPortfolio: true, hasHousehold: true, appInstalled: true }),
        NOT_REPORTING,
        COLOURED,
      ).phase,
    ).toBe("finished");
  });

  test("the theme step is done once the user has chosen any colour; crossing it off is the household's", () => {
    const theme = (user, next) =>
      gettingStartedSteps(setUp(next), NOT_REPORTING, user).nextSteps.find((step) => step.id === "theme");
    expect(theme(UNCOLOURED)).toEqual({ id: "theme", done: false, skipped: false });
    expect(theme(undefined)).toEqual({ id: "theme", done: false, skipped: false });
    expect(theme([{ userThemeAccent: null, userThemePanels: "tinted", userThemeTopBar: null }]).done).toBe(true);
    expect(theme([{ userThemeAccent: null, userThemePanels: null, userThemeTopBar: "accent" }]).done).toBe(true);
    // The row may come as a list (GET /api/user) or on its own
    expect(theme(COLOURED[0]).done).toBe(true);
    expect(theme(COLOURED, { skipped: ["theme"] })).toEqual({ id: "theme", done: true, skipped: false });
    expect(theme(UNCOLOURED, { skipped: ["theme"] })).toEqual({ id: "theme", done: false, skipped: true });
  });

  test("the invite step is done by a second user or by finishing its tour", () => {
    const invite = (next) => gettingStartedSteps(setUp(next), NOT_REPORTING).nextSteps.find((step) => step.id === "invite");
    expect(invite({})).toEqual({ id: "invite", done: false, skipped: false });
    expect(invite({ hasHousehold: true }).done).toBe(true);
    expect(invite({ inviteToured: true, skipped: ["invite"] })).toEqual({ id: "invite", done: true, skipped: false });
  });

  test("during setup the next steps don't count, done or skipped", () => {
    const state = gettingStartedSteps(progress({ hasTransactions: true, skipped: ["invite"] }), REPORTING);
    expect(state.phase).toBe("setup");
    expect(state.button).toEqual({ label: "Getting started", done: 1, total: 5 });
  });

  test("an older backend's answer, without the new fields: every next step is left", () => {
    const state = gettingStartedSteps(SET_UP, NOT_REPORTING);
    expect(state.phase).toBe("next");
    expect(state.nextSteps.every((step) => !step.done && !step.skipped)).toBe(true);
    expect(gettingStartedSteps({ ...SET_UP, skipped: null }, NOT_REPORTING).nextSteps[0].skipped).toBe(false);
  });
});

describe("showsGettingStarted", () => {
  const FINISHED = setUp({ skipped: ["checkAccount", "theme", "netWorth", "portfolio", "invite", "install"] });

  test("shows while a setup step or a next step is left, not once finished or hidden", () => {
    expect(showsGettingStarted(progress(), { hidden: false, open: false })).toBe(true);
    expect(showsGettingStarted(setUp(), { hidden: false, open: false, updates: NOT_REPORTING })).toBe(true);
    expect(showsGettingStarted(FINISHED, { hidden: false, open: false, updates: NOT_REPORTING })).toBe(false);
    // The user's colours are read too: choosing one finishes the theme step
    const themeLeft = setUp({ skipped: ["checkAccount", "netWorth", "portfolio", "invite", "install"] });
    const options = { hidden: false, open: false, updates: NOT_REPORTING };
    expect(showsGettingStarted(themeLeft, { ...options, user: UNCOLOURED })).toBe(true);
    expect(showsGettingStarted(themeLeft, { ...options, user: COLOURED })).toBe(false);
    expect(showsGettingStarted(FINISHED, { hidden: false, open: false, updates: REPORTING })).toBe(true);
    expect(showsGettingStarted(progress(), { hidden: true, open: false })).toBe(false);
    expect(showsGettingStarted(setUp(), { hidden: true, open: false })).toBe(false);
  });

  test("stays while open, so the last step's message can be read", () => {
    expect(showsGettingStarted(FINISHED, { hidden: false, open: true })).toBe(true);
  });

  test("never shows without progress (the request failed, or signed out)", () => {
    expect(showsGettingStarted(null, { hidden: false, open: true })).toBe(false);
  });
});
