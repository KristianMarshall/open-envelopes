// The app's service worker (vite-plugin-pwa, registerType "prompt"; plan:
// docs/features/update-now-and-reload.md). A new version of the app installs in
// the background and then waits: nothing reloads by itself. The snackbar
// (Components/AppUpdateSnackbar.jsx) says one is ready and reloads when asked;
// the Update now dialog (Components/Topbar/InstallUpdateDialog.jsx) does it
// once the update it started is done.
//
// It looks for a new version every hour and whenever the app comes back to
// the foreground (an installed app on a phone stays open for days), and when
// asked (checkForNewVersion).
import { registerSW } from "virtual:pwa-register";

const HOUR = 60 * 60 * 1000;

let waiting = false;
let registration = null;
const listeners = new Set();

const setWaiting = () => {
  waiting = true;
  listeners.forEach((listener) => listener());
};

const updateServiceWorker = registerSW({
  immediate: true,
  onNeedRefresh: setWaiting,
  onRegisteredSW(_url, swRegistration) {
    registration = swRegistration ?? null;
    if (!registration) return;
    setInterval(checkForNewVersion, HOUR);
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") checkForNewVersion();
    });
  },
});

/** Asks the server for a newer sw.js (a new version then installs and waits) */
export async function checkForNewVersion() {
  // Offline or the server down (during an update): the next check tries again
  await registration?.update().catch(() => {});
}

/** For useSyncExternalStore: whether a new version is waiting */
export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const isNewVersionWaiting = () => waiting;

/** Shows the new version: the waiting one takes over and the page reloads (a plain reload when none waits) */
export function reloadToUpdate() {
  if (waiting) updateServiceWorker(true);
  else window.location.reload();
}

/**
 * After an update the user started: waits up to `ms` for the new version to
 * install, then reloads into it. Without one by then it reloads anyway, and
 * the snackbar shows once the new version has installed.
 */
export async function reloadWhenInstalled(ms = 30_000) {
  await checkForNewVersion();
  if (!waiting)
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, ms);
      const unsubscribe = subscribe(() => {
        clearTimeout(timer);
        unsubscribe();
        resolve();
      });
    });
  reloadToUpdate();
}
