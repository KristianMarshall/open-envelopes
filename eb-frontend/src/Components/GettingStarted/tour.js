// Runs a getting-started tour with driver.js (plan:
// docs/plans/getting-started-tour.md). The one module that imports it: the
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
function toStep({ goes, opens, ...step }) {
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

/** Starts a tour of these stops (tours.js), ending one that runs first */
export function startTour(stops) {
  current?.destroy();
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
    onElementMissing: (_element, _step, { driver: missing }) => missing.destroy(),
    onDestroyed: () => {
      if (current === tour) setCurrent(null);
    },
  });
  setCurrent(tour);
  tour.drive();
}

/**
 * Starts a checklist step's tour, for the screen as it is now: the menu is a
 * drawer below the window's `sm` (it's chrome), and grids show cards below
 * the page's `sm` (LIST_VIEW_BREAKPOINT, as useListView decides).
 */
export function startStepTour(stepId) {
  const sm = appTheme.breakpoints.values.sm;
  const pageWidth = getPageWidth() ?? window.innerWidth;
  startTour(
    tourStops(stepId, {
      menuIsDrawer: window.innerWidth < sm,
      listView: pageWidth < sm,
      pathname: window.location.pathname,
    }),
  );
}
