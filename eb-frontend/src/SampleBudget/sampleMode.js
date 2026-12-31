// Sample budget mode (docs/code/sample-budget.md): the real pages on a built-in
// sample household, with nothing sent to the server. It is decided once per
// page load and never changes while the page is open, so no request can come
// from the wrong mode: entering and leaving both reload the page. The flag is
// this tab's sessionStorage, so a reload stays in the sample until Leave.
// utils/api.js answers every call from the sample engine while
// `isSampleBudget` is true; MainLayout shows the banner and turns off what
// talks to the server by itself. Leaving opens the getting-started checklist
// once the page is back (`checklistAfterLeaving`, GettingStartedFab.jsx).
// The public demo (`isDemo`, docs/ops/public-demo.md) is the app built to show
// nothing but the sample: no server, no signing in and nothing to leave to.

import ApiError from "../utils/ApiError";

const KEY = "sampleBudget";

/** Whether this build is the public demo, which is always in the sample budget */
export const isDemo = import.meta.env.VITE_DEMO === "1";

/** The error for anything the sample budget doesn't do (pages show its message) */
export const sampleRefusal = () =>
  new ApiError(
    403,
    isDemo
      ? "That isn't part of the demo. It works in a budget of your own."
      : "That isn't part of the sample budget. Leave it (at the top of the page) to do this in yours.",
    "sample",
  );

// These pages always talk to the real server (signing in, an invite link,
// an app's consent screen), so loading one leaves the sample
const REAL_ONLY = /^\/(login|link|connect)(\/|$)/;

function readFlag() {
  try {
    if (sessionStorage.getItem(KEY) !== "1") return false;
    if (!REAL_ONLY.test(globalThis.location?.pathname ?? "")) return true;
    sessionStorage.removeItem(KEY);
  } catch {
    // No storage (a private window that refuses it): never in the sample
  }
  return false;
}

/** Whether this page shows the sample budget (fixed for the page's life) */
export const isSampleBudget = isDemo || readFlag();

const ASSISTANT_KEY = "sampleOwnAssistant";

function readAssistantFlag() {
  try {
    return isSampleBudget && sessionStorage.getItem(ASSISTANT_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Whether the user's own budget has the assistant, known from before the
 * sample was entered: the sample has none and asks the server nothing
 */
export const ownAssistant = readAssistantFlag();

const CHECKLIST_KEY = "checklistAfterSample";

function takeChecklistFlag() {
  try {
    const left = sessionStorage.getItem(CHECKLIST_KEY) === "1";
    sessionStorage.removeItem(CHECKLIST_KEY);
    return left;
  } catch {
    // No storage: nothing to open
    return false;
  }
}

/** Whether this page load has just left the sample budget (once: it is taken) */
export const checklistAfterLeaving = takeChecklistFlag();

/** Reloads the app at `path` showing the sample budget (`assistantEnabled`: see `ownAssistant`) */
export function startSampleBudget(path = "/", assistantEnabled = false) {
  sessionStorage.setItem(KEY, "1");
  if (assistantEnabled) sessionStorage.setItem(ASSISTANT_KEY, "1");
  else sessionStorage.removeItem(ASSISTANT_KEY);
  globalThis.location.assign(path);
}

/** Reloads the app at `path` showing the user's own budget */
export function leaveSampleBudget(path = "/") {
  sessionStorage.removeItem(KEY);
  sessionStorage.setItem(CHECKLIST_KEY, "1");
  globalThis.location.assign(path);
}
