// "Can't reach the server" (docs/features/server-unreachable.md): a request that
// never got the backend's answer. fetchWrapper (utils/api.js) throws an
// ApiError with UNREACHABLE as its errorCode and unreachableText as its
// message, so every snackbar and alert that shows an error's message says what
// to check instead of "Failed to fetch". Pages that show the "Can't reach the
// server" screen ask isUnreachable.

export const UNREACHABLE = "unreachable";

/**
 * True for an answer that came from a proxy instead of the backend: nginx's or
 * SWAG's 502, 503 or 504 while the backend is down, whose body is HTML. The
 * backend's own 503s (a restore under way) are JSON with an `error` and keep
 * their message.
 * @param {number} status
 * @param {unknown} json - the parsed body, or null when it wasn't JSON
 */
export function isUnreachableAnswer(status, json) {
  return [502, 503, 504].includes(status) && typeof json?.error !== "string";
}

/** One line for snackbars and alerts; `online` is navigator.onLine */
export function unreachableText(online) {
  return online === false
    ? "This device is offline. Changes can't be saved until it's back online."
    : "Can't reach the budget's server. Check that it's running (and Docker, if it runs in Docker) and that this device is online.";
}

/** True for the error fetchWrapper throws when the server can't be reached */
export const isUnreachable = (error) => error?.errorCode === UNREACHABLE;

// The live updates' stream is opened again this long after it closed for good
// (ms): exponential backoff to a short cap, so it is back within 15 seconds
// of the server
const RECONNECT_DELAYS = [2000, 4000, 8000];
const RECONNECT_CAP = 15_000;

/** How long to wait before reopening the stream after `failures` failed tries in a row */
export const reconnectDelay = (failures) => RECONNECT_DELAYS[failures] ?? RECONNECT_CAP;

/** How long the stream is down before MainLayout says so (ms): a quick restart doesn't flash it */
export const STREAM_DOWN_NOTICE_AFTER = 15_000;
