// The second line of a user in Settings > Users: when they joined, how many
// passkeys they have and when they last signed in.
import { DateTime } from "luxon";

export const shortDate = (iso) => DateTime.fromISO(iso).toLocaleString(DateTime.DATE_MED);

export function userDetails(user) {
  const passkeys = `${user.passkeys} ${user.passkeys === 1 ? "passkey" : "passkeys"}`;
  const lastSignIn = user.lastSignIn
    ? `last sign-in ${shortDate(user.lastSignIn)}`
    : "not signed in yet";
  return `Joined ${shortDate(user.createdAt)} · ${passkeys} · ${lastSignIn}`;
}
