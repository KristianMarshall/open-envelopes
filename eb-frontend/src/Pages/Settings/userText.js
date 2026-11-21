// The second lines of Settings > Users: a user's (when they joined, how many
// passkeys they have, when they last signed in) and a passkey's.
import { DateTime } from "luxon";

export const shortDate = (iso) => DateTime.fromISO(iso).toLocaleString(DateTime.DATE_MED);

export function userDetails(user) {
  const passkeys = `${user.passkeys} ${user.passkeys === 1 ? "passkey" : "passkeys"}`;
  const lastSignIn = user.lastSignIn
    ? `last sign-in ${shortDate(user.lastSignIn)}`
    : "not signed in yet";
  return `Joined ${shortDate(user.createdAt)} · ${passkeys} · ${lastSignIn}`;
}

// The second line of one of Your passkeys
export function passkeyDetails(passkey) {
  const lastUsed = passkey.lastUsed ? ` · last used ${shortDate(passkey.lastUsed)}` : "";
  return `Added ${shortDate(passkey.created)}${lastUsed}`;
}
