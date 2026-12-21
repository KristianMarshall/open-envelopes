// What this site and the store app (store-app/, whose half is
// store-app/src/siteLinks.js) agree on: change both together. The app shows
// the site in a web view and adds its name to the user agent. Passkeys don't
// work there, so what needs one is a link the app watches for and opens in the
// phone's browser.
import { blend } from "@mui/system";

export const inStoreApp = () => navigator.userAgent.includes("OpenEnvelopesApp");

// Opens /app-sign-in in the browser, which answers at STORE_APP_SIGNED_IN
export const STORE_APP_SIGN_IN = "openenvelopes://sign-in";
export const STORE_APP_SIGNED_IN = "openenvelopes://signed-in";
// The app's list of budgets
export const STORE_APP_BUDGETS = "openenvelopes://budgets";
// Settings > Users, or this site's first page, in the browser
export const STORE_APP_PASSKEYS = "openenvelopes://passkeys";
export const STORE_APP_SET_UP = "openenvelopes://set-up";

// How solid the top bar's colour is over the page behind it (Topbar.jsx)
export const TOP_BAR_OPACITY = 0.75;

/** Tells the app the page's colours, for the strips behind the phone's own bars */
export function sendColoursToStoreApp({ topBar, background }) {
  const message = {
    type: "colours",
    topBar: blend(background.default, topBar.main, TOP_BAR_OPACITY),
    page: background.default,
    lightText: topBar.contrastText === "#fff",
  };
  window.ReactNativeWebView?.postMessage(JSON.stringify(message));
}
