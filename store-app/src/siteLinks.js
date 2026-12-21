// What the app and the budget's site agree on. The site's half is
// eb-frontend/src/utils/storeApp.js: change both together, and keep what an
// older server may still send.

/** Added to the web view's user agent, which is how the site knows it is in the app */
export const USER_AGENT = "OpenEnvelopesApp/0.2";

// Links the site opens, which the web view hands to the app
export const SIGN_IN_LINK = "openenvelopes://sign-in";
export const BUDGETS_LINK = "openenvelopes://budgets";
export const PASSKEYS_LINK = "openenvelopes://passkeys";
export const SET_UP_LINK = "openenvelopes://set-up";

/** Where the browser's sign-in page comes back to, with ?code= */
export const SIGNED_IN_LINK = "openenvelopes://signed-in";
