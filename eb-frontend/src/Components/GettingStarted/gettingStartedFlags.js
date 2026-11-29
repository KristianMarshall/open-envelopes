// The getting-started checklist's two per-device flags: whether it has opened
// by itself here once, and whether "Hide this" hid it here. Kept in
// localStorage; a module value stands in when storage is missing or blocked
// (a private window), so the flags still work until a reload. The top bar's
// "?" (Components/Topbar/GettingStartedButton.jsx) and Settings > Display
// ("Show it again", GettingStartedSection.jsx) read the hidden flag through
// `useHiddenHere`, so bringing it back shows the "?" at once.
import { useSyncExternalStore } from "react";

const OPENED_KEY = "gettingStarted:opened";
const HIDDEN_KEY = "gettingStarted:hidden";

const readFlag = (key) => {
  try {
    return localStorage.getItem(key) === "true";
  } catch {
    return false;
  }
};
const writeFlag = (key, value) => {
  try {
    if (value) localStorage.setItem(key, "true");
    else localStorage.removeItem(key);
  } catch {
    // see the top of this module
  }
};

export const openedBeforeHere = () => readFlag(OPENED_KEY);
export const markOpenedHere = () => writeFlag(OPENED_KEY, true);

let hidden = readFlag(HIDDEN_KEY);
const listeners = new Set();

/** Hides the checklist on this device ("Hide this"), or brings it back. */
export function setHiddenHere(value) {
  hidden = value;
  writeFlag(HIDDEN_KEY, value);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether "Hide this" hid the checklist on this device. */
export const useHiddenHere = () => useSyncExternalStore(subscribe, () => hidden);
