// The browser's offer to install the app, for the getting-started step
// "Install the app" (GettingStarted.jsx). Imported once at startup
// (src/index.jsx): Chromium fires `beforeinstallprompt` once, early, before
// the checklist exists, so this keeps the event (and stops the browser's own
// banner) until the step's Install button uses it. `useInstallPrompt` says
// whether one is waiting; `recordInstalled` tells the backend the app runs
// installed (POST /api/setup-progress/installed), once per page load: after
// an accepted prompt, on `appinstalled`, and from GettingStartedFab while the
// page runs as the installed app.
import { useSyncExternalStore } from "react";
import { fetchWrapper } from "../../utils/api";

let waiting = null;
const listeners = new Set();
const setWaiting = (event) => {
  waiting = event;
  listeners.forEach((listener) => listener());
};

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  setWaiting(event);
});
window.addEventListener("appinstalled", () => {
  setWaiting(null);
  recordInstalled();
});

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Whether the browser offered to install the app and it wasn't used yet. */
export const useInstallPrompt = () => useSyncExternalStore(subscribe, () => waiting !== null);

/** Whether the install prompt waits, read once (the tour's, when it starts). */
export const installPromptWaiting = () => waiting !== null;

let recorded = null;

/** Records once per page load that the app runs installed; a failure can be tried again. */
export function recordInstalled() {
  recorded ??= fetchWrapper({ method: "POST", url: "setup-progress/installed" }).catch((error) => {
    recorded = null;
    console.warn("Couldn't record that the app is installed:", error);
  });
  return recorded;
}

/** Shows the browser's install prompt (once: the event can't be used again). */
export async function promptInstall() {
  const event = waiting;
  if (!event) return;
  setWaiting(null);
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === "accepted") await recordInstalled();
}
