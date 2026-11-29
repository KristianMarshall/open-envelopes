import { describe, expect, test } from "vitest";
import {
  gettingStartedSteps,
  opensByItself,
  showsGettingStarted,
} from "./gettingStartedSteps";

const progress = (done = {}) => ({
  hasAccount: false,
  hasBalance: false,
  hasEnvelopes: false,
  hasBudgets: false,
  hasPay: false,
  hasGotPaid: false,
  ...done,
});
const SET_UP = progress({
  hasAccount: true,
  hasBalance: true,
  hasEnvelopes: true,
  hasBudgets: true,
  hasPay: true,
  hasGotPaid: true,
});

describe("gettingStartedSteps", () => {
  test("a new budget opens on the accounts step with none done", () => {
    expect(gettingStartedSteps(progress())).toEqual({
      steps: [
        { id: "accounts", done: false, started: false },
        { id: "pay", done: false, started: false },
        { id: "envelopes", done: false, started: false },
        { id: "gotPaid", done: false, started: false },
      ],
      doneCount: 0,
      openStep: "accounts",
      allDone: false,
    });
  });

  test("the open step is the first one not done, even when a later one is", () => {
    const state = gettingStartedSteps(progress({ hasAccount: true, hasBalance: true, hasBudgets: true }));
    expect(state.openStep).toBe("pay");
    expect(state.doneCount).toBe(2);
  });

  test("$0 starter accounts and envelopes start their steps but don't finish them", () => {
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
    expect(gettingStartedSteps(SET_UP)).toMatchObject({ doneCount: 4, openStep: null, allDone: true });
  });
});

describe("showsGettingStarted", () => {
  test("shows while a step is left, not once set up or hidden", () => {
    expect(showsGettingStarted(progress(), { hidden: false, open: false })).toBe(true);
    expect(showsGettingStarted(SET_UP, { hidden: false, open: false })).toBe(false);
    expect(showsGettingStarted(progress(), { hidden: true, open: false })).toBe(false);
  });

  test("stays while open, so the last step's message can be read", () => {
    expect(showsGettingStarted(SET_UP, { hidden: false, open: true })).toBe(true);
  });

  test("never shows without progress (the request failed, or signed out)", () => {
    expect(showsGettingStarted(null, { hidden: false, open: true })).toBe(false);
  });
});

describe("opensByItself", () => {
  test("only the first time it shows on this device", () => {
    expect(opensByItself(progress(), { hidden: false, openedBefore: false })).toBe(true);
    expect(opensByItself(progress(), { hidden: false, openedBefore: true })).toBe(false);
    expect(opensByItself(SET_UP, { hidden: false, openedBefore: false })).toBe(false);
    expect(opensByItself(progress(), { hidden: true, openedBefore: false })).toBe(false);
  });
});
