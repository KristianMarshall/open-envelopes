// Runs a getting-started tour with driver.js (plans:
// docs/features/getting-started-tour.md, docs/features/getting-started-round-2.md,
// docs/features/getting-started-round-3.md).
// The one module that imports it: the checklist starts a step's tour with
// `startStepTour`, the tour's button (TourPanel.jsx) reads `useTour()` and
// pauses, resumes, jumps and ends it, the getting-started button steps aside
// while a tour is on, and the menu drawer reads `useTourActive()` (the
// phone's drawer lets the focus stay in the tour's popover). The tour lives
// here rather than in a component, so it carries on while the user moves
// between pages. Its stops are in tours.js; TourStyles.jsx themes its popover
// from the app's theme and hands this module what the stops read and the
// router's `navigate`.
// Each stop knows its page (tours.js `page`): Back, a jump and Resume go
// there first. The popover's x pauses the tour (so do Escape, a tap on the
// dimmed page and an element that never came); the button then resumes it.
// A pause or a move to another page ends the driver.js tour, and showing a
// stop starts a new one at that stop: driver.js has no pause of its own.
// A demo runs on the sample budget (SampleBudget/sampleMode.js), and going
// into or out of it reloads the page, so a tour can be left to start on the
// next load: a one-time value in this tab's sessionStorage, which
// TourStyles.jsx takes when the page loads (`takeTourAfterReload`). A reload
// ends a tour, paused or not.
import { driver } from "driver.js";
import "driver.js/dist/driver.css";
import { useSyncExternalStore } from "react";
import { getPageWidth } from "../../Hooks/usePageMediaQuery";
import { agreedServices } from "../../Assistant/agreedServices";
import { inStoreApp } from "../../utils/storeApp";
import { isDemo, isSampleBudget, leaveSampleBudget, ownAssistant, startSampleBudget } from "../../SampleBudget/sampleMode";
import appTheme from "../../Theme/MainTheme";
import { fetchWrapper } from "../../utils/api";
import { installPromptWaiting, promptInstall } from "./installPrompt";
import { backFrom, resumeAt, tourParts, tourSample, tourStops, wayStart } from "./tours";

// Between a stop's element and the edge of its highlight
const STAGE_PADDING = 6;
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
// (`allowedElements`). Not tooltips: raised, they would catch the pointer.
// And the tour's own button and list (TourPanel.jsx)
const ABOVE_THE_TOUR =
  ".MuiDialog-root, .MuiPopover-root, .MuiPopper-root:not(.MuiTooltip-popper), [data-tour-panel]";
// The menu's first stop says where every page is once per browser (tours.js)
const MENU_EXPLAINED = "tourMenuExplained";

// The tour on now, running or paused: its stops, the stop it is at, the
// stops seen, and the driver.js tour showing it (none while paused)
let current = null;
// What the tour's button reads (a new object on every change)
let snapshot = null;
const listeners = new Set();
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};
function changed() {
  snapshot = current && {
    id: current.id,
    index: current.index,
    total: current.stops.length,
    paused: current.paused,
    // At the end of a page (a breather): the next part's name
    next: current.stops[current.index].breather ? current.stops[current.index].next : null,
    parts: current.parts.map((part) => ({
      name: part.name,
      seen: current.seen.has(part.last),
      current: current.index >= part.start && current.index <= part.end,
    })),
  };
  listeners.forEach((listener) => listener());
}

/**
 * The tour on now, for its button: `{ id, index, total, paused, next, parts }`
 * (`id` the checklist step it is for, which Budget Config opens its pay
 * settings for; `next` the next part's name at the end of a page, a breather; each part
 * `{ name, seen, current }`), or null without one
 */
export const useTour = () => useSyncExternalStore(subscribe, () => snapshot);

/** Whether a tour is showing (not paused): the phone's menu drawer leaves it the focus */
export const useTourActive = () => useSyncExternalStore(subscribe, () => Boolean(snapshot && !snapshot.paused));

// The step whose tour starts on the next page load
const AFTER_RELOAD = "tourAfterReload";
const DEMO_SHOWN = "demoShown";

// The public demo greets a new visitor with the look around, once per browser
// and only on the Dashboard, where it starts (a link to another page shows it)
function takeDemoWelcome() {
  if (window.location.pathname !== "/") return null;
  try {
    if (localStorage.getItem(DEMO_SHOWN)) return null;
    localStorage.setItem(DEMO_SHOWN, "1");
    return "around";
  } catch {
    // No storage: it would come back on every load
    return null;
  }
}

/** The tour for this page load, if any (once: it is taken) */
export function takeTourAfterReload() {
  if (isDemo) return takeDemoWelcome();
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
function reloadWithTour(sample, path, stepId, assistantEnabled) {
  if (stepId) sessionStorage.setItem(AFTER_RELOAD, stepId);
  else sessionStorage.removeItem(AFTER_RELOAD);
  if (sample) startSampleBudget(path, assistantEnabled);
  else leaveSampleBudget(path);
}

// What the stops read (TourStyles.jsx hands it over): `progress`, the main
// loader's setup progress (GET /api/setup-progress), `hasInvestments`, the
// main loader's (an investment account exists), `available`, Available
// to Budget's balance as shown, and `gotPaidTotal`, what Got Paid would move
// now (both null off the pages that have them).
// And the waiting stop's check while one shows
let context = { progress: null, hasInvestments: false, available: null, gotPaidTotal: null };
let recheck = null;
// The router's navigate (TourStyles.jsx), for a stop on another page
let navigate = (path) => window.location.assign(path);

/**
 * Hands the tours what their stops read (TourStyles.jsx does, whenever the
 * loaders read it again: after every save and SSE burst). A waiting stop
 * checks its condition again.
 */
export function setTourContext(next) {
  context = next;
  recheck?.();
}

/** Hands the tours the router's navigate (TourStyles.jsx) */
export function setTourNavigate(next) {
  navigate = next;
}

// A waiting stop (tours.js `waitsFor`): already done when it shows, it says
// "Done ✓" and waits for Next. Else its condition is checked when the
// progress changes and when the page does (throttled), until the stop ends.
// Once it holds, driver.js's own `advance()` shows the stop done (its "Your
// turn" label turns into a tick) and moves on after the step's
// `advanceDelay`, or finishes the tour on the last stop. A text that reads
// the context or the page (`describe`) is written again when it changes.
function waitFor({ waitsFor, describe }, tour, signal) {
  if (waitsFor(context)) {
    tour.updatePopover({ instruction: "Done ✓", popoverClass: "app-tour app-tour-your-turn app-tour-done" });
    return;
  }
  let timer;
  let written = describe?.(context);
  const stop = () => {
    observer.disconnect();
    clearTimeout(timer);
    if (recheck === check) recheck = null;
  };
  const check = () => {
    timer = undefined;
    if (signal.aborted) return;
    if (waitsFor(context)) {
      stop();
      // What it pointed at went away with the user's turn (the assistant's
      // notice, once agreed to): driver.js would wait for it to come back
      if (!tour.getActiveElement()?.isConnected) return tour.moveNext();
      tour.updatePopover({ instruction: "Nice one" });
      tour.advance();
      return;
    }
    const text = describe?.(context);
    const element = tour.getState("popover")?.description;
    if (text !== written && element) {
      written = text;
      element.innerHTML = text;
    }
  };
  const observer = new MutationObserver(() => {
    timer ??= setTimeout(check, RECHECK_AFTER);
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
  recheck = check;
  signal.addEventListener("abort", stop);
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
// sliding in, has settled). It is the user's turn ("Your turn", and the link
// pulses), and in Next's place Take me there taps the link for whoever looks
// for a button.
// (driver.js's own `advanceOn` would move on at once. The listener goes on
// in `onHighlightStarted`, which has the step's abort signal:
// `onHighlighted` waits for the highlight's animation.) A stop that opens
// something ends the tour when tapped. A breather pauses the tour or carries on.
// `actions` are what a choice may do besides moving on: `startStep` starts
// another step's tour, `revalidate` reads the loaders again.
function markedStep({ fallback, ...marked }, actions) {
  // The element is looked up when the stop is shown
  if (fallback)
    return markedStep(
      { ...marked, element: () => document.querySelector(marked.element) ?? document.querySelector(fallback) },
      actions,
    );
  const { goes, opens, installs, waitsFor, choices, breather, ...step } = marked;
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
  // instead); Next makes way for Skip this bit. A stop done before it showed
  // ("Done ✓") has a Next of ours in Skip's place: driver.js keeps its own
  // locked until the stop is done its way, which moves on, and refuses a tap
  // on anything with its Next class (so ours has its own)
  if (waitsFor) {
    const describe = typeof step.popover.description === "function" ? step.popover.description : undefined;
    return {
      ...step,
      advanceDelay: SUCCESS_BEAT,
      onHighlighted: (_element, _step, { driver: tour, signal }) => waitFor({ waitsFor, describe }, tour, signal),
      popover: {
        ...step.popover,
        instruction: "Your turn",
        showButtons: ["previous", "close"],
        popoverClass: "app-tour app-tour-your-turn",
        // Both: the done class (waitFor) shows Next in Skip's place, since the
        // page may say it is done only after the popover is drawn
        onPopoverRender: ({ footerButtons }, { driver: tour }) =>
          footerButtons.append(
            footerButton("Skip this bit", "app-tour-skip", () => tour.moveNext()),
            footerButton("Next", "app-tour-next", () => tour.moveNext()),
          ),
      },
    };
  }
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
            end: endTour,
            start: actions.startStep,
            // Out of the sample budget at `path`, then that step's tour (none: no tour)
            leaveSample: (path, stepId) => {
              endTour();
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
  // The end of a page: look around it (the tour pauses, and its button offers
  // the next page), or carry straight on
  if (breather)
    return {
      ...step,
      // Above the button, at its right end
      popover: {
        ...step.popover,
        align: "end",
        showButtons: ["previous", "close"],
        popoverClass: "app-tour app-tour-choosing",
        onPopoverRender: ({ footerButtons }) =>
          footerButtons.append(
            footerButton("Look around", "app-tour-choice", pauseTour),
            footerButton("Continue", "app-tour-choice", resumeTour),
          ),
      },
    };
  if (goes)
    return {
      ...step,
      onHighlightStarted: (element, _step, { driver: tour, index, signal }) => {
        element?.addEventListener(
          "click",
          () =>
            setTimeout(() => {
              // Unless the user moved on meanwhile (Back, or the tour ended)
              if (tour.getActiveIndex() === index) tour.moveNext();
            }, AFTER_TAP),
          { signal, once: true },
        );
      },
      popover: {
        ...step.popover,
        instruction: "Your turn",
        showButtons: ["previous", "close"],
        popoverClass: "app-tour app-tour-your-turn",
        onPopoverRender: ({ footerButtons }, { driver: tour }) =>
          footerButtons.append(footerButton("Take me there", "app-tour-go", () => tour.getActiveElement()?.click())),
      },
    };
  if (opens) return { ...step, advanceOn: "click" };
  return step;
}

// Brings a stop's element into view, if it isn't: to the middle, clear of the
// sticky top bar. Not left to driver.js, which scrolls whenever any of the
// element is out of view, so a table taller than the window went to its
// middle: such an element stays where it is while its top shows with enough
// of it below (a third of the window), else its top goes under the bar
function bringIntoView(element) {
  if (!element) return;
  const { top, bottom, left, right, height } = element.getBoundingClientRect();
  if (top >= 0 && left >= 0 && bottom <= window.innerHeight && right <= window.innerWidth) return;
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const bar = document.querySelector("header")?.getBoundingClientRect().bottom ?? 0;
  if (height <= window.innerHeight - bar) element.scrollIntoView({ behavior, block: "center", inline: "center" });
  else if (top < bar || top > (window.innerHeight * 2) / 3) window.scrollBy({ behavior, top: top - bar - STAGE_PADDING });
}

// A drawer may still slide when a stop in it shows (the menu's on a slow
// phone, the assistant's as it opens): the popover is placed again once it
// stands still, or it could cover the element
function settleWithDrawer(element, tour, signal) {
  const slides = element?.closest(".MuiDrawer-paper")?.getAnimations() ?? [];
  if (slides.length === 0) return;
  Promise.allSettled(slides.map((slide) => slide.finished)).then(() => {
    if (!signal.aborted) tour.refresh();
  });
}

// A stop as driver.js takes it. A text that reads the tours' context (a
// function of it, tours.js) is written when the stop shows, since what it
// reads may change on the way (Available to Budget, on the page that has it).
// Every stop records that it was reached (the button's count and ticks),
// and Back is ours (`backFrom`): none where nothing but links comes before
function toStep(stops, index, actions) {
  const stop = stops[index];
  const step = markedStep(stop, actions);
  const own = step.onHighlightStarted;
  const withReached = {
    ...step,
    onHighlightStarted: (element, driveStep, options) => {
      reached(index);
      bringIntoView(element);
      settleWithDrawer(element, options.driver, options.signal);
      own?.(element, driveStep, options);
    },
    popover: {
      ...step.popover,
      ...(backFrom(stops, index) === null && { disableButtons: ["previous"] }),
    },
  };
  const describe = stop.popover?.description;
  if (typeof describe !== "function") return withReached;
  const onPopoverRender = withReached.popover.onPopoverRender;
  return {
    ...withReached,
    popover: {
      ...withReached.popover,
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

// A stop was shown: the tour is at it now, and its page part may be seen
function reached(index) {
  if (!current) return;
  current.index = index;
  current.seen.add(index);
  if (current.stops[index].explainsMenu)
    try {
      localStorage.setItem(MENU_EXPLAINED, "1");
    } catch {
      // No storage: it says so again next time
    }
  changed();
}

// The driver.js tour that shows the current tour's stops, from `index`. It
// ends one of three ways: we stop it (`stopDriver`: to pause, to show a stop
// on another page, or to end the tour), it is done (Done on the last stop,
// a tap that moves past it), or anything else (x, Escape, a tap on the
// dimmed page, an element that never came), which pauses
function drive(tour, index) {
  const removeSpots = addBrowserSpots();
  // driver.js keeps Tab among the popover and the stop's element, on the
  // window, even when the element moved the focus itself (the grid's row
  // editing goes to the next cell): such a Tab stops at the document
  const keepHandledTab = (event) => {
    if (event.key === "Tab" && event.defaultPrevented) event.stopPropagation();
  };
  document.addEventListener("keydown", keepHandledTab);
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let stoppedBy = null;
  const shown = driver({
    steps: tour.stops.map((_stop, stopIndex) => toStep(tour.stops, stopIndex, tour.actions)),
    popoverClass: "app-tour",
    // Its moves from stop to stop are timed with Date.now(), which the e2e
    // tests freeze (they run with reduced motion, so they get none)
    animate: !reducedMotion,
    showProgress: true,
    progressText: "{{current}} of {{total}}",
    nextBtnText: "Next",
    prevBtnText: "Back",
    doneBtnText: "Done",
    closeBtnLabel: "Pause tour",
    overlayOpacity: 0.45,
    stagePadding: STAGE_PADDING,
    // Ours (bringIntoView)
    scrollIntoView: false,
    waitForElement: WAIT_FOR_ELEMENT,
    allowedElements: ABOVE_THE_TOUR,
    // Back may go to another page first
    onPrevClick: () => {
      const before = backFrom(tour.stops, tour.index);
      if (before !== null) showStop(wayStart(tour.stops, before));
    },
    // The element never came (the user went elsewhere): the tour pauses
    onElementMissing: (_element, _step, { driver: missing }) => missing.destroy(),
    // driver.js says why it ended: "done" for Done on the last stop and for a
    // tap that moves past it (an `opens` stop); the rest pause, unless we
    // stopped it ourselves
    onDestroyed: (_element, _step, { reason }) => {
      removeSpots();
      document.removeEventListener("keydown", keepHandledTab);
      if (current !== tour || tour.driver !== shown) return;
      tour.driver = null;
      if (stoppedBy) return;
      if (reason === "done") {
        setCurrent(null);
        tour.actions.onDone?.();
        return;
      }
      tour.paused = true;
      changed();
    },
  });
  tour.driver = shown;
  tour.stopDriver = (why) => {
    stoppedBy = why;
    shown.destroy();
  };
  tour.paused = false;
  shown.drive(index);
}

function setCurrent(tour) {
  if (current?.driver) current.stopDriver("replaced");
  current = tour;
  changed();
}

// Shows a stop of the current tour, going to its page first
function showStop(at) {
  const tour = current;
  if (!tour) return;
  if (tour.driver) tour.stopDriver("moving");
  tour.index = at;
  tour.paused = false;
  changed();
  const { page } = tour.stops[at];
  if (page && page !== window.location.pathname)
    Promise.resolve(navigate(page)).then(() => {
      if (current === tour && !tour.driver) drive(tour, at);
    });
  else drive(tour, at);
}

/** Pauses the tour (its button resumes it) */
export function pauseTour() {
  if (!current?.driver) return;
  current.stopDriver("pause");
  current.paused = true;
  changed();
}

/** Carries on from where the tour paused; at the end of a page, with the next one */
export function resumeTour() {
  if (!current) return;
  showStop(resumeAt(current.stops, current.index, window.location.pathname));
}

/** Jumps to a part of the tour (its page's first stop, after the way there) */
export function jumpToPart(partIndex) {
  const part = current?.parts[partIndex];
  if (part) showStop(part.first);
}

/** Ends the tour, running or paused */
export function endTour() {
  setCurrent(null);
}

/**
 * Starts a tour of these stops (tours.js), ending one that is on first.
 * `id` is the checklist step it is for.
 * `onDone` runs when the tour is finished: Done on the last stop, a tap on a
 * last stop that opens something, or a last waiting stop done or skipped;
 * pausing it or ending it from its button doesn't. `startStep(stepId)` is a
 * choice's `tour.start` and `revalidate` its `revalidate` (startStepTour
 * passes them).
 */
export function startTour(stops, { id, onDone, startStep, revalidate } = {}) {
  setCurrent({
    id,
    stops,
    parts: tourParts(stops),
    actions: { onDone, startStep, revalidate },
    index: 0,
    seen: new Set(),
    paused: false,
    driver: null,
  });
  showStop(0);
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

function menuExplained() {
  try {
    return localStorage.getItem(MENU_EXPLAINED) === "1";
  } catch {
    return false;
  }
}

/**
 * Starts a checklist step's tour, for the screen as it is now: the menu is a
 * drawer below the window's `sm` (it's chrome), and grids show cards below
 * the page's `sm` (LIST_VIEW_BREAKPOINT, as useListView decides).
 * `assistantEnabled` and `updates` (the main loader's, for the updates step)
 * are what the checklist knows; `onSaved` reads the loaders again: once
 * the invite tour's Done is recorded, at the assistant tour's Done (its
 * step is done once a chat is saved, which sends no event), and after a choice that saves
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
    reloadWithTour(true, samplePath, stepId, assistantEnabled);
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
      ownAssistant,
      demo: isDemo,
      storeApp: inStoreApp(),
      assistantNotice: agreedServices().length === 0,
      progress: context.progress,
      menuExplained: menuExplained(),
    }),
    {
      id: stepId,
      onDone: { invite: () => recordInviteToured(onSaved), assistant: onSaved }[stepId],
      startStep: (nextStepId) => startStepTour(nextStepId, options),
      revalidate: onSaved,
    },
  );
}
