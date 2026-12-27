// Restoring a backup from the app (docs/features/device-backups.md, phase 3):
// sending an encrypted file, and waiting while the backend hands it to the
// backup container, which replaces the database, and restarts. Used by
// Settings > Backups' RestoreDialog and the fresh install's
// RestoreOnSetup. A restore signs everyone out (backups hold no sessions),
// so the wait reads the public GET /api/restore-status with plain fetch. The
// app then opens on the sign-in screen (Pages/Login/AfterRestore.jsx).
import { apiUrl, fetchOrUnreachable, unreachableError } from "../utils/api";
import { isUnreachableAnswer } from "../utils/unreachable";
import { tabId } from "../utils/tabId";
import { keepRestoreCode } from "./restoreCode";

const WAIT_EVERY_MS = 3000;
const WAIT_LIMIT_MS = 20 * 60 * 1000;

/**
 * POSTs an encrypted backup (a File or Blob) to an API path, with its
 * passphrase and any other headers (URI-encoded, since headers are Latin-1).
 * Keeps the code it answers (restoreCode.js). Throws an Error with the
 * server's message.
 */
export async function sendBackupFile(path, file, passphrase, headers = {}) {
  const response = await fetchOrUnreachable(apiUrl(path), {
    method: "POST",
    credentials: "include",
    headers: {
      "Content-Type": "application/octet-stream",
      "x-tab-id": tabId,
      "x-backup-passphrase": encodeURIComponent(passphrase),
      ...headers,
    },
    body: file,
  });
  if (response.ok) {
    keepRestoreCode((await response.json()).code);
    return;
  }
  if (response.status === 413) throw new Error("The file is larger than the server accepts.");
  let json = null;
  try {
    json = await response.json();
  } catch {
    // Not JSON: a proxy's page
  }
  if (isUnreachableAnswer(response.status, json)) throw unreachableError();
  throw new Error(json?.error || `The restore was refused (${response.status}).`);
}

/**
 * Waits until the restore ends: "restored" (the backend restarted with the
 * backup), "failed" (the budget is as it was) or "unknown" (no answer in 20
 * minutes). The backend is down for a moment while it restarts, so failed
 * requests just mean "not yet".
 */
export async function waitForRestore() {
  const started = Date.now();
  while (Date.now() - started < WAIT_LIMIT_MS) {
    await new Promise((resolve) => setTimeout(resolve, WAIT_EVERY_MS));
    try {
      const response = await fetch(apiUrl("restore-status"), { cache: "no-store" });
      const { state } = await response.json();
      if (state === "restored" || state === "failed") return state;
    } catch {
      // Restarting
    }
  }
  return "unknown";
}
