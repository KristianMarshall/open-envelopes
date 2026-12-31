// Small helpers for the budget's address and the sign-in, with no phone
// parts, so `npm test` can run them.

// The budget's address as a person types it ("budget.example.ts.net", or the
// whole link) made into an origin, or null when it isn't one. HTTPS only:
// passkeys and the session cookie need it.
export function budgetOrigin(typed) {
  const text = typed.trim();
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(text) && !/^https:\/\//i.test(text)) return null;
  try {
    const url = new URL(/^https:\/\//i.test(text) ? text : `https://${text}`);
    return url.hostname.includes(".") && !url.username ? `https://${url.host}` : null;
  } catch {
    return null;
  }
}

/** The public demo: a made-up budget with no server and no signing in (docs/ops/public-demo.md) */
export const DEMO_ADDRESS = "https://demo.openenvelopes.ca";

/** Whether a page belongs to the budget at `address` */
export const isBudgetPage = (url, address) => url === address || url.startsWith(`${address}/`);

/** The address without https://, as the app shows it */
export const shownAddress = (address) => address.replace("https://", "");

/** The one-time code in the link the browser came back with, or null */
export const codeFrom = (link) => /[?&]code=([A-Za-z0-9_-]{43})(?:&|#|$)/.exec(link)?.[1] ?? null;

/** base64 (what expo-crypto makes) as base64url without padding */
export const toBase64Url = (base64) => base64.replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");

/** A file name from the page, without anything that could leave the folder */
export const safeFileName = (name) =>
  // eslint-disable-next-line no-control-regex -- control characters are what it removes
  String(name ?? "").replace(/[\u0000-\u001f\\/:*?"<>|]/g, "_").replace(/^\.+/, "").slice(-120) || "file";
