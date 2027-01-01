// Signing in on a new device with one that is signed in already ("Sign in
// with another device"). The new device asks and shows a QR code and a short
// code, both standing for its request; the signed-in device opens the request
// (/approve), approves it with a passkey and gets a 6-digit code, which the
// person types on the new device. The code goes that way round so that
// approving a stranger's QR code isn't enough to let the stranger in, and it
// works only in the session that asked. Why: docs/features/sign-in-with-another-device.md.
//
// Requests live in memory: they last minutes, and a restart only means
// starting again.
const crypto = require("crypto");
const ApiError = require("../utils/ApiError");
const { newLinkToken } = require("../utils/linkToken");
const { normalizeSetupCode } = require("../utils/setupCode");

const REQUEST_MS = 5 * 60 * 1000;
const CODE_MS = 2 * 60 * 1000;
const MAX_TRIES = 3;
// How long the approving device can still say "not me" and undo all of it
const USED_MS = 60 * 60 * 1000;
// "Just this once" signs the device out after this long, used or not
const JUST_ONCE_MS = 12 * 60 * 60 * 1000;
// No look-alikes (0 and O, 1, I and L), since a person types it
const SHORT_CODE_LETTERS = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

const requests = new Map();

function removeExpired() {
  for (const [id, request] of requests) if (request.expires <= Date.now()) requests.delete(id);
}

function newShortCode() {
  const letters = Array.from({ length: 8 }, () => SHORT_CODE_LETTERS[crypto.randomInt(SHORT_CODE_LETTERS.length)]);
  return `${letters.slice(0, 4).join("")}-${letters.slice(4).join("")}`;
}

/**
 * A new device asks to be signed in.
 * @param {{ label: string, kind: string }} device - From utils/deviceName.js
 * @param {string} ip
 * @returns {{ id: string, shortCode: string, expiresIn: number }} - In ms, since a browser's clock can be wrong
 */
function startRequest(device, ip) {
  removeExpired();
  const id = newLinkToken();
  const request = { id, shortCode: newShortCode(), device, ip, expires: Date.now() + REQUEST_MS, status: "waiting" };
  requests.set(id, request);
  return { id, shortCode: request.shortCode, expiresIn: REQUEST_MS };
}

/** The request with this ID, in any state; 404 when there is none (any more) */
function findRequest(id) {
  removeExpired();
  const request = typeof id === "string" ? requests.get(id) : undefined;
  if (!request) throw new ApiError(404, "This request has expired. Start again on the new device.");
  return request;
}

/** The request still waiting for a yes or no; 410 when it has had one */
function waitingRequest(id) {
  const request = findRequest(id);
  if (request.status !== "waiting")
    throw new ApiError(410, "This request was already answered. Start again on the new device.");
  return request;
}

/** The ID of the waiting request with this short code (any case, with or without the dash) */
function findShortCode(shortCode) {
  removeExpired();
  const typed = typeof shortCode === "string" ? normalizeSetupCode(shortCode) : "";
  for (const request of requests.values())
    if (request.status === "waiting" && normalizeSetupCode(request.shortCode) === typed) return request.id;
  throw new ApiError(404, "That code isn't right, or it has expired. Check it on the new device.");
}

/**
 * Says yes, for the person whose passkey was just checked: the 6-digit code
 * to type on the new device, which works for CODE_MS.
 */
function approveRequest(id, { userID, passkeyID, justOnce }) {
  const request = waitingRequest(id);
  const code = String(crypto.randomInt(1_000_000)).padStart(6, "0");
  Object.assign(request, { status: "approved", code, expires: Date.now() + CODE_MS, tries: 0, userID, passkeyID, justOnce });
  return code;
}

/** Says no, before or after the code was shown */
function refuseRequest(id) {
  const request = findRequest(id);
  if (request.status === "used") throw new ApiError(410, "That device is signed in already.");
  request.status = "refused";
}

/**
 * The new device's half: the typed code, from the session that asked. Uses
 * the request up and says who to sign in, or throws; the third wrong code
 * ends the request.
 * @returns {{ userID: number, passkeyID: number, device: Object }} - `device` is for the session
 */
function finishRequest(id, typed) {
  const request = findRequest(id);
  if (request.status === "refused") throw new ApiError(410, "This was stopped on your other device.");
  if (request.status === "used") throw new ApiError(410, "That code was already used. Start again.");
  if (request.status === "waiting")
    throw new ApiError(400, "Answer on your other device first. It then shows the code to type here.");
  const code = typeof typed === "string" ? typed.replace(/\s/g, "") : "";
  if (code !== request.code) {
    request.tries += 1;
    if (request.tries < MAX_TRIES) throw new ApiError(400, "That code isn't right. Check it on your other device.");
    requests.delete(id);
    throw new ApiError(410, "That code was wrong too many times. Start again.");
  }
  const device = {
    id: crypto.randomUUID(),
    ...request.device,
    signedIn: Date.now(),
    until: request.justOnce ? Date.now() + JUST_ONCE_MS : null,
  };
  Object.assign(request, { status: "used", deviceID: device.id, expires: Date.now() + USED_MS });
  return { userID: request.userID, passkeyID: request.passkeyID, device };
}

const requestOf = (deviceID) => [...requests.values()].find((request) => request.deviceID === deviceID);

/** Notes the passkey a device saved right after signing in, so "not me" removes it too */
function notePasskey(deviceID, passkeyID) {
  const request = requestOf(deviceID);
  if (request) request.savedPasskeyID = passkeyID;
}

/** That passkey, or undefined */
const savedPasskey = (deviceID) => requestOf(deviceID)?.savedPasskeyID;

module.exports = {
  REQUEST_MS,
  CODE_MS,
  JUST_ONCE_MS,
  startRequest,
  findRequest,
  waitingRequest,
  findShortCode,
  approveRequest,
  refuseRequest,
  finishRequest,
  notePasskey,
  savedPasskey,
};
