// The getting-started checklist's flags, per user: whether "Hide this" hid it
// and whether the welcome was answered (and, from before the welcome, whether
// it had opened by itself once). They are on the user row
// (the main layout loader's `user`, GET /api/user) and saved with PATCH
// /api/user/getting-started, so hiding it on the phone hides it on the
// desktop too. The getting-started button (GettingStartedFab.jsx) and
// Settings > Display ("Show it again", GettingStartedSection.jsx) read them
// here. Before v2.33.1 they were kept per device in localStorage: a device
// that still has them carries them over to the user once (takeDeviceFlags).
import { fetchWrapper } from "../../utils/api";

// GET /api/user answers the row in a list
const rowOf = (user) => (Array.isArray(user) ? user[0] : user);

/** Whether the user hid the checklist ("Hide this"). */
export const isHidden = (user) => Boolean(rowOf(user)?.userGettingStartedHidden);

/** Whether the user has answered the welcome (WelcomeDialog.jsx). */
export const isWelcomed = (user) => Boolean(rowOf(user)?.userWelcomed);

/** Saves one or more flags, e.g. `{ userGettingStartedHidden: true }`. */
export const saveFlags = (body) =>
  fetchWrapper({ method: "PATCH", url: "user/getting-started", body });

// The old per-device keys and the column each one became
const DEVICE_KEYS = {
  userGettingStartedOpened: "gettingStarted:opened",
  userGettingStartedHidden: "gettingStarted:hidden",
};

/** Whether this device still has the old flag for `column` set. */
export function deviceFlag(column) {
  try {
    return localStorage.getItem(DEVICE_KEYS[column]) === "true";
  } catch {
    return false;
  }
}

/**
 * Carries this device's old flags over to the user: saves the ones set here
 * and not yet on the row, then removes them from the device.
 * @returns {Promise<boolean>} whether anything was saved (read the user again)
 */
export async function takeDeviceFlags(user) {
  const row = rowOf(user);
  if (!row) return false;
  const body = {};
  for (const column of Object.keys(DEVICE_KEYS))
    if (deviceFlag(column) && !row[column]) body[column] = true;
  if (Object.keys(body).length > 0) await saveFlags(body);
  try {
    Object.values(DEVICE_KEYS).forEach((key) => localStorage.removeItem(key));
  } catch {
    // no storage here (a private window): nothing was carried over
  }
  return Object.keys(body).length > 0;
}
