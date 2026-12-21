// The store app (trial) shows this site in a web view and adds this name to
// its user agent. Passkeys don't work there, so signing in goes through the
// phone's browser: the app watches for STORE_APP_SIGN_IN, opens /app-sign-in
// in the browser and gets the answer at STORE_APP_SIGNED_IN.
export const inStoreApp = () => navigator.userAgent.includes("OpenEnvelopesApp");

export const STORE_APP_SIGN_IN = "openenvelopes://sign-in";
export const STORE_APP_SIGNED_IN = "openenvelopes://signed-in";
