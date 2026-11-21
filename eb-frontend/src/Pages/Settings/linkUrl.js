// The address of an invite or reset link (Pages/PasskeyLink). The token goes
// in the fragment, which browsers never send to a server, so it stays out of
// proxy logs and Referer headers.
export const linkUrl = (token, origin = window.location.origin) => `${origin}/link#${token}`;
