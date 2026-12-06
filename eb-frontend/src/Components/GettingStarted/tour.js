// Runs a getting-started tour with driver.js (plans:
// docs/features/getting-started-tour.md, docs/plans/getting-started-round-2.md).
// The one module that imports it: the checklist starts a step's tour with
// `startStepTour`, the getting-started button and the menu drawer read
// `useTourActive()` (the button hides, and the phone's drawer lets the focus
// stay in the tour's popover). The tour lives here rather than in a
// component, so it carries on while the user moves between pages. Its stops
// are in tours.js; TourStyles.jsx themes its popover from the app's theme and
// hands this module the setup progress that waiting stops check.
// A demo runs on the sample budget (SampleBudget/sampleMode.js), and going
// into or out of it reloads the page, so a tour can be left to start on the
// next load: a one-time value in this tab's sessionStorage, which
// TourStyles.jsx takes when the page loads (`takeTourAfterReload`).
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useSyncExternalStore } from "react";
import { getPageWidth } from "../../Hooks/usePageMediaQuery";
import { isSampleBudget, leaveSampleBudget, startSampleBudget } from "../../SampleBudget/sampleMode";
import appTheme from "../../Theme/MainTheme";
import { fetchWrapper } from "../../utils/api";
import { installPromptWaiting, promptInstall } from "./installPrompt";
import { tourSample, tourStops } from "./tours";

// How long a stop waits for its element: the next page's loader and code
const WAIT_FOR_ELEMENT = 8000;
// A tapped link moves on after this, so the next page (and the phone's menu
// drawer, sliding in) has settled before the popover is placed
const AFTER_TAP = 300;
// A waiting stop shows its tick this long before it moves on
const SUCCESS_BEAT = 600;
// A waiting stop checks again at most this often while the page changes
const RECHECK_AFTER = 200;
// MUI's dialogs and their popups (Select menus, Autocomplete lists, date
// pickers) stay usable above the tour's overlay: driver.js raises them
// (`allowedElements`). Not tooltips: raised, they would catch the pointer
const DIALOGS_AND_POPUPS = ".MuiDialog-root, .MuiPopover-root, .MuiPopper-root:not(.MuiTooltip-popper)";

let current = null;
const listeners = new Set();
const setCurrent = (tour) => {
  current = tour;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether a tour is running (it re-renders the caller when one starts or ends) */
export const useTourActive = () => useSyncExternalStore(subscribe, () => current !== null);

// The step whose tour starts on the next page load
const AFTER_RELOAD = "tourAfterReload";

/** The tour left for this page load, if any (once: it is taken) */
export function takeTourAfterReload() {
  try {
    const stepId = sessionStorage.getItem(AFTER_RELOAD);
    sessionStorage.removeItem(AFTER_RELOAD);
    return stepId;
  } catch {
    // No storage: no tour waiting
    return null;
  }
}

// Reloads into the sample budget (`sample`) or out of it at `path`, with
// that step's tour (if any) starting when the page is back
function reloadWithTour(sample, path, stepId) {
  if (stepId) sessionStorage.setItem(AFTER_RELOAD, stepId);
  else sessionStorage.removeItem(AFTER_RELOAD);
  if (sample) startSampleBudget(path);
  else leaveSampleBudget(path);
}

// What the stops read (TourStyles.jsx hands it over): `progress`, the main
// loader's setup progress (GET /api/setup-progress), and `available`,
// Available to Budget's balance as shown (null off the pages that have it).
// And the waiting stop's check while one shows
let context = { progress: null, available: null };
let recheck = null;

/**
 * Hands the tours what their stops read (TourStyles.jsx does, whenever the
 * loaders read it again: after every save and SSE burst). A waiting stop
 * checks its condition again.
 */
export function setTourContext(next) {
  context = next;
  recheck?.();
}

// A waiting stop (tours.js `waitsFor`): its condition is checked when the
// stop shows, when the progress changes and when the page does (throttled),
// until the stop ends. Once it holds, driver.js's own `advance()` shows the
// stop done (its "Your turn" label turns into a tick) and moves on after the
// step's `advanceDelay`, or finishes the tour on the last stop.
function waitFor(waitsFor, tour, signal) {
  let timer;
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    if (recheck === check) recheck = null;
  };
  const check = () => {
    timer = undefined;
    if (signal.aborted || !waitsFor(context)) return;
    stop();
    tour.updatePopover({ instruction: "Nice one" });
    tour.advance();
  };
  const observer = new MutationObserver(() => {
    timer ??= setTimeout(check, RECHECK_AFTER);
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
  recheck = check;
  signal.addEventListener("abort", stop);
  check();
}

// A button of ours in the popover's footer, beside driver.js's own (it only
// handles clicks on its own buttons, so this one's click is its own)
function footerButton(label, className, onClick) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = `driver-popover-footer-btn ${className}`;
  button.textContent = label;
  button.addEventListener("click", onClick);
  return button;
}

// Our marks on a stop (tours.js) as driver.js options. A link: a tap on it
// moves on (after a moment, so the next page, or the phone's menu drawer
// sliding in, has settled), and Next is that tap. (driver.js's own
// `advanceOn` runs the step's `onNextClick`, so it can't be both. The
// listener goes on in `onHighlightStarted`, which has the step's abort
// signal: `onHighlighted` waits for the highlight's animation.) A stop
// that opens something ends the tour when tapped. `actions` are what a
// choice may do besides moving on: `startStep` starts another step's tour,
// `revalidate` reads the loaders again.
function markedStep({ goes, opens, installs, fallback, waitsFor, choices, ...step }, actions) {
  // The element is looked up when the stop is shown
  if (fallback)
    return markedStep(
      {
        ...step,
        element: () => document.querySelector(step.element) ?? document.querySelector(fallback),
        opens,
      },
      actions,
    );
  // The browser's install prompt shows with the popover, which says what to
  // choose in it: called here, inside the click that started the tour, since
  // Chrome shows it only then (startStepTour checks)
  if (installs)
    return {
      ...step,
      onHighlightStarted: () =>
        promptInstall().catch((error) => console.warn("Couldn't show the install prompt:", error)),
    };
  // The user's turn: driver.js's `instruction` is the "Your turn" label (and
  // keeps Next from moving on: a tap on the overlay nudges the popover
  // instead); Next makes way for Skip this bit
  if (waitsFor)
    return {
      ...step,
      advanceDelay: SUCCESS_BEAT,
      onHighlighted: (_element, _step, { driver: tour, signal }) => waitFor(waitsFor, tour, signal),
      popover: {
        ...step.popover,
        instruction: "Your turn",
        showButtons: ["previous", "close"],
        popoverClass: "app-tour app-tour-your-turn",
        onPopoverRender: ({ footerButtons }, { driver: tour }) =>
          footerButtons.append(footerButton("Skip this bit", "app-tour-skip", () => tour.moveNext())),
      },
    };
  // The choices replace Next and Done; the last is the main one. While one
  // that saves something runs, none can be chosen again
  if (choices)
    return {
      ...step,
      popover: {
        ...step.popover,
        showButtons: ["previous", "close"],
        popoverClass: "app-tour app-tour-choosing",
        onPopoverRender: ({ footerButtons }, { driver: tour }) => {
          const next = {
            next: () => tour.moveNext(),
            end: () => tour.destroy(),
            start: actions.startStep,
            // Out of the sample budget at `path`, then that step's tour (none: no tour)
            leaveSample: (path, stepId) => {
              tour.destroy();
              reloadWithTour(false, path, stepId);
            },
          };
          const buttons = choices.map(({ label, onChoose }) =>
            footerButton(label, "app-tour-choice", async () => {
              buttons.forEach((button) => (button.disabled = true));
              try {
                await onChoose({ tour: next, revalidate: actions.revalidate });
              } finally {
                buttons.forEach((button) => (button.disabled = false));
              }
            }),
          );
          footerButtons.append(...buttons);
        },
      },
    };
  if (goes)
    return {
      ...step,
      onHighlightStarted: (element, _step, { driver: tour, index, signal }) =>
        element?.addEventListener(
          "click",
          () =>
            setTimeout(() => {
              // Unless the user moved on meanwhile (Back, or the tour ended)
              if (tour.getActiveIndex() === index) tour.moveNext();
            }, AFTER_TAP),
          { signal, once: true },
        ),
      popover: { ...step.popover, onNextClick: (element) => element?.click() },
    };
  if (opens) return { ...step, advanceOn: "click" };
  return step;
}

// A stop as driver.js takes it. A text that reads the tours' context (a
// function of it, tours.js) is written when the stop shows, since what it
// reads may change on the way (Available to Budget, on the page that has it)
function toStep(stop, actions) {
  const step = markedStep(stop, actions);
  const describe = stop.popover?.description;
  if (typeof describe !== "function") return step;
  const onPopoverRender = step.popover.onPopoverRender;
  return {
    ...step,
    popover: {
      ...step.popover,
      // Not empty: driver.js leaves an empty text out
      description: " ",
      onPopoverRender: (popover, options) => {
        popover.description.innerHTML = describe(context);
        onPopoverRender?.(popover, options);
      },
    },
  };
}

// The install tour's popover can't point at the browser's own UI, so it points
// at a 1px spot near where the browser shows it (tours.js: `browser-*`)
const BROWSER_SPOTS = {
  "browser-top": { top: 4, left: "50%" },
  "browser-menu": { top: 4, right: 4 },
  "browser-bottom": { bottom: 4, left: "50%" },
};
function addBrowserSpots() {
  const spots = Object.entries(BROWSER_SPOTS).map(([name, place]) => {
    const spot = document.createElement("div");
    spot.dataset.tour = name;
    spot.setAttribute("aria-hidden", "true");
    Object.assign(spot.style, { position: "fixed", width: "1px", height: "1px", pointerEvents: "none" });
    Object.entries(place).forEach(([side, value]) => (spot.style[side] = typeof value === "number" ? `${value}px` : value));
    document.body.append(spot);
    return spot;
  });
  return () => spots.forEach((spot) => spot.remove());
}

/**
 * Starts a tour of these stops (tours.js), ending one that runs first.
 * `onDone` runs when the tour is finished: Done on the last stop, a tap on a
 * last stop that opens something, or a last waiting stop done or skipped;
 * closing it early (x, Escape) doesn't. `startStep(stepId)` is a choice's
 * `tour.start` and `revalidate` its `revalidate` (startStepTour passes them).
 */
export function startTour(stops, { onDone, startStep, revalidate } = {}) {
  current?.destroy();
  const removeSpots = addBrowserSpots();
  // driver.js keeps Tab among the popover and the stop's element, on the
  // window, even when the element moved the focus itself (the grid's row
  // editing goes to the next cell): such a Tab stops at the document
  const keepHandledTab = (event) => {
    if (event.key === "Tab" && event.defaultPrevented) event.stopPropagation();
  };
  document.addEventListener("keydown", keepHandledTab);
  const tour = driver({
    steps: stops.map((stop) => toStep(stop, { startStep, revalidate })),
    popoverClass: "app-tour",
    // Its moves from stop to stop are timed with Date.now(), which the e2e
    // tests freeze (they run with reduced motion, so they get none)
    animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    showProgress: true,
    progressText: "{{current}} of {{total}}",
    nextBtnText: "Next",
    prevBtnText: "Back",
    doneBtnText: "Done",
    closeBtnLabel: "Close tour",
    overlayOpacity: 0.6,
    stagePadding: 6,
    // Clear of the sticky top bar
    scrollIntoView: { block: "center" },
    waitForElement: WAIT_FOR_ELEMENT,
    allowedElements: DIALOGS_AND_POPUPS,
    // The element never came (the user went elsewhere): the tour ends
    onElementMissing: (_element, _step, { driver: missing }) => missing.destroy(),
    // driver.js says why it ended: "done" for Done on the last stop and for a
    // tap that moves past it (an `opens` stop), "close" for x and Escape
    onDestroyed: (_element, _step, { reason }) => {
      removeSpots();
      document.removeEventListener("keydown", keepHandledTab);
      if (current === tour) setCurrent(null);
      if (reason === "done") onDone?.();
    },
  });
  setCurrent(tour);
  tour.drive();
}

// Finishing the invite tour ticks off its step (the household's), since the
// tour shows how and doesn't make anyone invite; the other tours only show the way
async function recordInviteToured(onSaved) {
  try {
    await fetchWrapper({ method: "POST", url: "setup-progress/invite-toured" });
    onSaved?.();
  } catch (error) {
    console.warn("Couldn't record the invite tour:", error);
  }
}

/**
 * Starts a checklist step's tour, for the screen as it is now: the menu is a
 * drawer below the window's `sm` (it's chrome), and grids show cards below
 * the page's `sm` (LIST_VIEW_BREAKPOINT, as useListView decides).
 * `assistantEnabled` and `updates` (the main loader's, for the updates step)
 * are what the checklist knows; `onSaved` reads the loaders again: once
 * the invite tour's Done is recorded, and after a choice that saves
 * something (the envelopes tour's examples), so the checklist and the page
 * follow. A choice's `tour.start` starts another step's tour with the same.
 * A demo on the sample budget (tours.js `sample`), started from the user's
 * own budget, reloads into the sample at its page and starts there.
 */
export function startStepTour(stepId, options = {}) {
  const { assistantEnabled = false, updates, onSaved } = options;
  // Its switch is on the page only while the updater reports
  if (stepId === "updates" && !updates?.autoUpdate)
    throw new Error("The updates tour needs the updater to report.");
  const samplePath = tourSample(stepId);
  if (samplePath && !isSampleBudget) {
    reloadWithTour(true, samplePath, stepId);
    return;
  }
  const sm = appTheme.breakpoints.values.sm;
  const pageWidth = getPageWidth() ?? window.innerWidth;
  startTour(
    tourStops(stepId, {
      menuIsDrawer: window.innerWidth < sm,
      listView: pageWidth < sm,
      pathname: window.location.pathname,
      // Chrome shows its install prompt only inside a click: the assistant's
      // start_tour has none (unless the user's Send was a moment ago), so
      // then the tour points at the browser's menu
      canInstall: installPromptWaiting() && Boolean(navigator.userActivation?.isActive),
      assistantEnabled,
      progress: context.progress,
    }),
    {
      onDone: stepId === "invite" ? () => recordInviteToured(onSaved) : undefined,
      startStep: (nextStepId) => startStepTour(nextStepId, options),
      revalidate: onSaved,
    },
  );
}
