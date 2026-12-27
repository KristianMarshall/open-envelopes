// The one-time code the server gives whoever starts a restore, for making a new
// passkey when the backup comes from another address (Pages/Login/AfterRestore.jsx;
// docs/features/device-backups.md, "Another address"). Kept for this tab, so it
// is still there when the page reloads after the restore, or a phone reloads it
// meanwhile. The server decides how long it works.
import { fetchWrapper } from "../utils/api";

const KEY = "restoreCode";

export const keepRestoreCode = (code) => sessionStorage.setItem(KEY, code);
export const forgetRestoreCode = () => sessionStorage.removeItem(KEY);

/** The restored household, `[{ userID, userEmail }]`, or null when this tab didn't just restore one */
export async function restoredPeople() {
  const code = sessionStorage.getItem(KEY);
  if (!code) return null;
  try {
    return await fetchWrapper({ method: "POST", url: "restored/people", body: { code } });
  } catch (error) {
    // Used, too old, or the restore failed; anything else (restarting) may pass
    if (error.status === 410) forgetRestoreCode();
    return null;
  }
}

/** Makes a reset link for one of them and returns its token, for the /link page */
export async function newPasskeyToken(userID) {
  const body = { code: sessionStorage.getItem(KEY), userID };
  return (await fetchWrapper({ method: "POST", url: "restored/link", body })).token;
}
