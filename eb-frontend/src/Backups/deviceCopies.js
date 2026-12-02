// Copies of the server's backups kept on this device
// (docs/features/device-backups.md, phase 2), in the browser's private file
// storage for the site (the origin private file system): no prompt, on phones
// too. MainLayout's DeviceCopiesCheck calls syncCopies a while after the app
// opens, at most every few hours; Settings > Backups calls it at once and
// shows what is held.
//
// The files are encrypted with the household's passphrase on the server, so
// this module never sees the budget. They are kept per install
// (backups/<installID>/<name>.enc, GET /api/backups' `installID`): after a
// reinstall, the new, empty budget's backups go in a folder of their own and
// the old budget's copies stay, so they can still be restored. Which copies
// are kept is copiesToKeep (deviceCopiesRules.js).
import { apiUrl, fetchOrUnreachable, fetchWrapper, unreachableError } from "../utils/api";
import { isUnreachableAnswer } from "../utils/unreachable";
import { tabId } from "../utils/tabId";
import { copiesToKeep, deviceLabel } from "./deviceCopiesRules";

const ROOT = "backups";
// { deviceID, keys: { <installID>: passphraseSetAt of its copies },
//   currentInstallID: the install of the last check, so the "Can't reach the
//   server" screen can tell this budget's copies from another's }
const STATE = "device.json";
const OFF_KEY = "deviceBackups:off";
const CHECKED_KEY = "deviceBackups:checkedAt";
const CHECK_EVERY = 6 * 60 * 60 * 1000;

export const copiesSupported = () => Boolean(globalThis.navigator?.storage?.getDirectory);

// localStorage can be missing or refuse (private windows); the copies still work
const readLocal = (key) => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
const writeLocal = (key, value) => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Not saved: the next page load checks again
  }
};

/** True when the person turned copies off on this device */
export const copiesTurnedOff = () => readLocal(OFF_KEY) === "1";

async function rootFolder() {
  const storage = await navigator.storage.getDirectory();
  return storage.getDirectoryHandle(ROOT, { create: true });
}

async function readState(root) {
  try {
    const file = await (await root.getFileHandle(STATE)).getFile();
    return JSON.parse(await file.text());
  } catch {
    return {};
  }
}

// createWritable writes to a temporary file that replaces the old one on
// close(), so a cut-off write never leaves half a copy
async function writeFile(folder, name, data) {
  const handle = await folder.getFileHandle(name, { create: true });
  const writable = await handle.createWritable();
  await writable.write(data);
  await writable.close();
}

const encName = (name) => `${name}.enc`;

async function filesIn(folder) {
  const names = [];
  for await (const [name, handle] of folder.entries())
    if (handle.kind === "file" && name.endsWith(".enc")) names.push(name.slice(0, -".enc".length));
  return names.sort().reverse();
}

/**
 * What this device holds: { deviceID, currentInstallID, installs: [{
 * installID, files }] }, each install's backup names newest first (installs
 * without copies left out); currentInstallID is the server's at the last
 * check, or null
 */
export async function heldCopies() {
  const root = await rootFolder();
  const state = await readState(root);
  const installs = [];
  for await (const [name, handle] of root.entries()) {
    if (handle.kind !== "directory") continue;
    const files = await filesIn(handle);
    if (files.length > 0) installs.push({ installID: name, files });
  }
  return { deviceID: state.deviceID ?? null, currentInstallID: state.currentInstallID ?? null, installs };
}

/** One copy as a File, for "Save to a file" */
export async function copyFile(installID, name) {
  const folder = await (await rootFolder()).getDirectoryHandle(installID);
  return (await folder.getFileHandle(encName(name))).getFile();
}

/** Saves one copy as `<name>.enc` through a link to its bytes, as a download does */
export async function saveCopyToFile(installID, name) {
  const file = await copyFile(installID, name);
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = encName(name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** Deletes one install's copies (Settings, for a budget that won't be restored) */
export async function deleteInstallCopies(installID) {
  await (await rootFolder()).removeEntry(installID, { recursive: true });
}

async function download(name) {
  const response = await fetchOrUnreachable(apiUrl(`backups/file/${encodeURIComponent(name)}`), {
    credentials: "include",
    headers: { "x-tab-id": tabId },
  });
  // The backend's errors are JSON; a proxy's page means it isn't answering
  if (!response.ok && isUnreachableAnswer(response.status, await response.json().catch(() => null)))
    throw unreachableError();
  if (!response.ok) throw new Error(`Downloading ${name} for this device's copies failed (${response.status}).`);
  return response.arrayBuffer();
}

/**
 * Brings this device's copies up to date with the server and reports them.
 * Without `force`, does nothing when it checked in the last few hours.
 * Returns what the device holds, or null when it didn't check.
 */
export async function syncCopies({ force = false } = {}) {
  if (!copiesSupported()) return null;
  const checkedAt = Number(readLocal(CHECKED_KEY));
  if (!force && checkedAt && Date.now() - checkedAt < CHECK_EVERY) return null;
  writeLocal(CHECKED_KEY, String(Date.now()));

  const answer = await fetchWrapper({ url: "backups" });
  const root = await rootFolder();
  const state = await readState(root);
  const deviceID = state.deviceID ?? crypto.randomUUID();
  const keys = { ...state.keys };
  const off = copiesTurnedOff();
  let files = [];

  if (off) {
    // Only this install's copies: another install's are the way back to it
    if (answer.installID) await root.removeEntry(answer.installID, { recursive: true }).catch(() => {});
    delete keys[answer.installID];
  } else if (answer.available && answer.passphraseSetAt && answer.installID) {
    const folder = await root.getDirectoryHandle(answer.installID, { create: true });
    const wanted = copiesToKeep(answer.backups);
    const held = await filesIn(folder);
    // A new passphrase: every copy is fetched again under it
    const newKey = keys[answer.installID] !== answer.passphraseSetAt;
    for (const name of wanted) if (newKey || !held.includes(name)) await writeFile(folder, encName(name), await download(name));
    for (const name of held) if (!wanted.includes(name)) await folder.removeEntry(encName(name));
    keys[answer.installID] = answer.passphraseSetAt;
    files = wanted;
    // Asks the browser not to clear the copies when space runs low
    if (wanted.length > 0) await navigator.storage.persist?.().catch(() => false);
  } else if (answer.installID) {
    // No passphrase or no backups folder: report what is held, change nothing
    files = await filesIn(await root.getDirectoryHandle(answer.installID, { create: true }));
    // Nothing to say before the household has a passphrase
    if (!answer.passphraseSetAt && files.length === 0) return heldCopies();
  }

  await writeFile(root, STATE, JSON.stringify({ deviceID, keys, currentInstallID: answer.installID ?? null }));
  await fetchWrapper({
    method: "POST",
    url: "backups/devices",
    body: { deviceID, label: deviceLabel(navigator.userAgent), files },
  });
  return heldCopies();
}

/** Turns copies on this device on or off, then brings them up to date */
export async function setCopiesOn(on) {
  writeLocal(OFF_KEY, on ? null : "1");
  return syncCopies({ force: true });
}
