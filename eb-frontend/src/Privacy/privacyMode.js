// Privacy mode: one switch, per device, that shows every amount as `$••••`
// (for using the app in public or sharing the screen). A plain module (no
// React), like `undoStack.js`: the money formatters in `utils/common.js`
// (`formatMoney` and friends) read it with `isPrivate()`, and a component
// that shows money calls `usePrivacyMode()` so it re-renders when it flips.
// The top bar's eye button and Settings > Display call `setPrivate()`.
// Kept in localStorage under `privacyMode` ("1" while on); off when storage
// can't be read (a private window, blocked site data).
import { useSyncExternalStore } from "react";

const KEY = "privacyMode";

function readSaved() {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

let on = readSaved();
const listeners = new Set();

export const isPrivate = () => on;

export function setPrivate(value) {
  on = Boolean(value);
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Not saved: it still applies until the page is reloaded
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether amounts are hidden; re-renders the component when it changes */
export const usePrivacyMode = () => useSyncExternalStore(subscribe, isPrivate);
