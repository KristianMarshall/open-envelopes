// The app's service worker (vite-plugin-pwa, registerType "prompt"; plan:
// docs/features/update-now-and-reload.md). A new version of the app installs in
// the background and then waits: nothing reloads by itself. The snackbar
// (Components/AppUpdateSnackbar.jsx) says one is ready and reloads when asked;
// the Update now dialog (Components/Sidebar/InstallUpdateDialog.jsx) does it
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

// One reload, whichever of the two ways below notices the new version first
let reloading = false;
const reloadOnce = () => {
  if (reloading) return;
  reloading = true;
  window.location.reload();
};

registerSW({
  immediate: true,
  onNeedRefresh: setWaiting,
  // The plugin's own reload when the new version takes over a page it runs
  onNeedReload: reloadOnce,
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

/**
 * Shows the new version: the waiting one takes over, then the page reloads
 * into it (a plain reload when none waits). The page reloads itself once the
 * new version is active, rather than waiting for the plugin's "controlling"
 * event: a page the service worker doesn't run (opened with a hard refresh,
 * or the first visit) never gets that event, so Reload did nothing there.
 * After 3 seconds it reloads anyway.
 */
export function reloadToUpdate() {
  const next = registration?.waiting;
  if (!next) return reloadOnce();
  next.addEventListener("statechange", () => {
    if (next.state === "activated") reloadOnce();
  });
  setTimeout(reloadOnce, 3000);
  next.postMessage({ type: "SKIP_WAITING" });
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
