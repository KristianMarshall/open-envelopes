// Runs a getting-started tour with driver.js (plan:
// docs/features/getting-started-tour.md). The one module that imports it: the
// checklist starts a step's tour with `startStepTour`, the getting-started
// button and the menu drawer read `useTourActive()` (the button hides, and
// the phone's drawer lets the focus stay in the tour's popover). The tour
// lives here rather than in a component, so it carries on while the user
// moves between pages. Its stops are in tours.js; TourStyles.jsx themes its
// popover from the app's theme.
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useSyncExternalStore } from "react";
import { getPageWidth } from "../../Hooks/usePageMediaQuery";
import appTheme from "../../Theme/MainTheme";
import { fetchWrapper } from "../../utils/api";
import { installPromptWaiting, promptInstall } from "./installPrompt";
import { tourStops } from "./tours";

// How long a stop waits for its element: the next page's loader and code
const WAIT_FOR_ELEMENT = 8000;
// A tapped link moves on after this, so the next page (and the phone's menu
// drawer, sliding in) has settled before the popover is placed
const AFTER_TAP = 300;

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

// Our marks on a stop (tours.js) as driver.js options. A link: a tap on it
// moves on (after a moment, so the next page, or the phone's menu drawer
// sliding in, has settled), and Next is that tap. (driver.js's own
// `advanceOn` runs the step's `onNextClick`, so it can't be both. The
// listener goes on in `onHighlightStarted`, which has the step's abort
// signal: `onHighlighted` waits for the highlight's animation.) A stop
// that opens something ends the tour when tapped, and the dialog is usable.
function toStep({ goes, opens, installs, fallback, ...step }) {
  // The element is looked up when the stop is shown
  if (fallback)
    return toStep({
      ...step,
      element: () => document.querySelector(step.element) ?? document.querySelector(fallback),
      opens,
    });
  // Done reads Install and shows the browser's own prompt (it can't be
  // highlighted: the install tour's popover sits where Chrome shows it)
  if (installs)
    return {
      ...step,
      popover: {
        ...step.popover,
        doneBtnText: "Install",
        onNextClick: (_element, _step, { driver: tour }) => {
          tour.destroy();
          promptInstall();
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
 * `onDone` runs when the user presses Done on the last stop; closing the tour
 * early (x, Escape) doesn't call it.
 */
export function startTour(stops, { onDone } = {}) {
  current?.destroy();
  const removeSpots = addBrowserSpots();
  const tour = driver({
    steps: stops.map(toStep),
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
    // The element never came (the user went elsewhere): the tour ends
    // driver.js runs `onDoneClick` instead of ending the tour, so it ends it
    // itself; only the last stop's Done button calls it, unlike
    // `onDestroyStarted`, which a close also reaches
    ...(onDone && {
      onDoneClick: (_element, _step, { driver: finished }) => {
        finished.destroy();
        onDone();
      },
    }),
    onElementMissing: (_element, _step, { driver: missing }) => missing.destroy(),
    onDestroyed: () => {
      removeSpots();
      if (current === tour) setCurrent(null);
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
 * are what the checklist knows; `onSaved` runs once the invite tour's Done
 * is recorded (the checklist reads the progress again).
 */
export function startStepTour(stepId, { assistantEnabled = false, updates, onSaved } = {}) {
  // Its switch is on the page only while the updater reports
  if (stepId === "updates" && !updates?.autoUpdate)
    throw new Error("The updates tour needs the updater to report.");
  const sm = appTheme.breakpoints.values.sm;
  const pageWidth = getPageWidth() ?? window.innerWidth;
  startTour(
    tourStops(stepId, {
      menuIsDrawer: window.innerWidth < sm,
      listView: pageWidth < sm,
      pathname: window.location.pathname,
      canInstall: installPromptWaiting(),
      assistantEnabled,
    }),
    { onDone: stepId === "invite" ? () => recordInviteToured(onSaved) : undefined },
  );
}
