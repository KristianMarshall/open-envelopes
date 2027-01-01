// The public routes of signing in (mounted before the /api gate): passkey
// sign-in, the first account's registration (only while no user exists), the
// invite and reset links of Settings > Users (the /link page), restoring a
// backup on a fresh install, a new passkey after a restore at another address,
// signing in on a new device with one that is signed in, and logging out. Each ceremony is two requests, options then verify, with its
// challenge kept in the session in between (Services/passkey.service.js).
const express = require("express");
const router = express.Router();
const { asyncHandler, authRateLimiter } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
const { text } = require("../utils/pickColumns");
const { transactionWrapper } = require("../db/db");
const { userTable, passkeyTable, passkeyLinkTable } = require("../db/queries");
const passkeys = require("../Services/passkey.service");
const appSignIn = require("../Services/appSignIn.service");
const deviceSignIn = require("../Services/deviceSignIn.service");
const { parseLinkToken, assertLinkUsable } = require("../utils/linkToken");
const { setupCodeMatches } = require("../utils/setupCode");
const { deviceFrom } = require("../utils/deviceName");
const { compareConnections } = require("../utils/sameConnection");
const { closeUserStreams } = require("./Events.route");
const { MAX_BACKUP_BYTES, restoreEncrypted } = require("../Services/restore.service");
const { restoreCodeWorks, endRestoreCode } = require("../Services/restoreCode.service");

require("../Services/passport.service").initPassport();

const SIGN_IN = "pendingPasskeyAuthentication";
const REGISTRATION = "pendingPasskeyRegistration";
const LINK = "pendingPasskeyLink";
const APPROVAL = "pendingDeviceApproval";
// When set, the first account's registration needs it (utils/setupCode.js)
const SETUP_CODE = process.env.SETUP_CODE || null;

router.use(["/api/login/passkey", "/api/register/passkey", "/api/register/restore", "/api/restored", "/api/link", "/api/app-sign-in", "/api/device-sign-in"], authRateLimiter);

/** The email or username a form sent: trimmed text; 400 when empty */
function userEmailFrom(body) {
  const email = text(255)(body?.email ?? "", "email").trim();
  if (!email) throw new ApiError(400, "Email or username is required");
  return email;
}

/** 401 unless registrationState's answer is "open" */
function assertRegistrationOpen(state, closedMessage = "Registration is closed. Ask for an invite link.") {
  if (state === "deleted")
    throw new ApiError(401, "This budget was deleted. Set a new SETUP_CODE on the server to start another.");
  if (state !== "open") throw new ApiError(401, closedMessage);
}

// Without an email the browser offers every passkey it has for this site.
// With one, only that user's (an unknown email gets the same as none).
router.post(
  "/api/login/passkey/options",
  asyncHandler(async (req, res) => {
    let userID = null;
    let userPasskeys = [];
    if (req.body?.email) {
      const user = await userTable.findUserByEmail(userEmailFrom(req.body));
      if (user) {
        userID = user.userID;
        userPasskeys = await passkeyTable.userPasskeys(userID);
      }
    }
    const options = await passkeys.signInOptions(userPasskeys);
    passkeys.startPending(req, SIGN_IN, { challenge: options.challenge, userID });
    res.json(options);
  }),
);

router.post(
  "/api/login/passkey/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, SIGN_IN);
    const credentialID = req.body?.id;
    if (typeof credentialID !== "string" || credentialID.length > 255)
      throw new ApiError(400, "Invalid passkey response");

    const passkey = await passkeyTable.findPasskey(credentialID);
    const signedIn = await passkeys.checkSignIn(req.body, passkey, pending);
    await passkeyTable.recordSignIn(passkey.publicKeyCredentialID, signedIn);

    const [user] = await userTable.getUser(passkey.userID);
    await passkeys.signInSession(req, user, passkey.publicKeyCredentialID);
    res.json({ success: true, userEmail: user.userEmail });
  }),
);

router.get(
  "/api/register/open",
  asyncHandler(async (req, res) => {
    const state = await userTable.registrationState();
    const open = state === "open";
    res.json({ open, needsCode: open && SETUP_CODE !== null, deleted: state === "deleted" });
  }),
);

// A fresh install's first screen can restore a backup instead of creating an
// account (docs/features/device-backups.md, phase 3): only while nobody has
// registered, and behind the setup code like registration. The file is an
// encrypted backup (Settings > Backups), with its passphrase in
// x-backup-passphrase and the code in x-setup-code, both URI-encoded.
router.post(
  "/api/register/restore",
  express.raw({ type: "application/octet-stream", limit: MAX_BACKUP_BYTES }),
  asyncHandler(async (req, res) => {
    assertRegistrationOpen(
      await userTable.registrationState(),
      "This budget is set up already. Restore from Settings > Backups.",
    );
    const header = (name) => {
      try {
        return decodeURIComponent(req.get(name) ?? "");
      } catch {
        throw new ApiError(400, "Invalid header.");
      }
    };
    if (SETUP_CODE !== null && !setupCodeMatches(header("x-setup-code"), SETUP_CODE))
      throw new ApiError(401, "Wrong setup code. It's in the .env file as SETUP_CODE.");
    const code = await restoreEncrypted(req.body, header("x-backup-passphrase"), "the setup screen");
    res.status(202).json({ state: "restoring", code });
  }),
);

// After a restore, whoever started it can make a new passkey: the ones in the
// backup don't work when this address isn't the one it was made at. Their code
// (Services/restoreCode.service.js) lists the household's names, and picking
// one makes a reset link for it, which the page opens (/link).
async function assertRestoreCode(body) {
  if (!(await restoreCodeWorks(body?.code)))
    throw new ApiError(410, "The time to make a new passkey after the restore is over.");
}

router.post(
  "/api/restored/people",
  asyncHandler(async (req, res) => {
    await assertRestoreCode(req.body);
    const users = await userTable.listUsers(0);
    res.json(users.map(({ userID, userEmail }) => ({ userID, userEmail })));
  }),
);

router.post(
  "/api/restored/link",
  asyncHandler(async (req, res) => {
    await assertRestoreCode(req.body);
    const userID = parseId(req.body.userID, "Invalid user ID");
    if (!(await userTable.userExists(userID))) throw new ApiError(404, "User not found");
    await passkeyLinkTable.cancelResetLinks(userID);
    const { token } = await passkeyLinkTable.createLink({ kind: "reset", userID, createdBy: userID });
    res.json({ token });
  }),
);

// Registration of the first account; afterwards people join by invite link.
// The setup code is checked here: verify needs the challenge only a passing
// options request saves.
router.post(
  "/api/register/passkey/options",
  asyncHandler(async (req, res) => {
    assertRegistrationOpen(await userTable.registrationState());
    if (SETUP_CODE !== null && !setupCodeMatches(req.body?.setupCode, SETUP_CODE))
      throw new ApiError(401, "Wrong setup code. It's in the .env file as SETUP_CODE.");
    const userEmail = userEmailFrom(req.body);
    const { options, userHandle } = await passkeys.newPasskeyOptions(userEmail);
    passkeys.startPending(req, REGISTRATION, {
      challenge: options.challenge,
      userEmail,
      userHandle: userHandle.toString("base64url"),
    });
    res.json(options);
  }),
);

router.post(
  "/api/register/passkey/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, REGISTRATION);
    const passkey = await passkeys.checkNewPasskey(req.body, pending);

    let user;
    let passkeyID;
    await transactionWrapper(async (connection) => {
      // Locks the (empty) table, so two first registrations can't both pass
      assertRegistrationOpen(await userTable.registrationState(connection, { lock: true }));
      await userTable.clearBudgetDeleted(connection);
      user = await userTable.insertUser(pending.userEmail, connection);
      passkeyID = await passkeyTable.insertPasskey(
        user.userID,
        passkey,
        Buffer.from(pending.userHandle, "base64url"),
        connection,
      );
    });

    await passkeys.signInSession(req, user, passkeyID);
    res.json({ success: true, userEmail: user.userEmail });
  }),
);

// --- Invite and reset links ---------------------------------------------
// The token comes in the body (the page reads it from the URL's fragment,
// which no server sees). Unknown: 404; used or expired: 410.

async function usableLink(body) {
  return assertLinkUsable(await passkeyLinkTable.findLink(parseLinkToken(body?.token)));
}

router.post(
  "/api/link/info",
  asyncHandler(async (req, res) => {
    const link = await usableLink(req.body);
    res.json({
      kind: link.kind,
      email: link.email,
      createdBy: link.createdBy,
      expires: link.expires,
      signedInAs: req.user?.userEmail ?? null,
    });
  }),
);

// An invite makes a new user (the name the inviter typed) with a random
// WebAuthn user ID; a reset reuses the user's, so a password manager replaces
// its old entry for this site instead of keeping two
router.post(
  "/api/link/passkey/options",
  asyncHandler(async (req, res) => {
    const link = await usableLink(req.body);
    let handle;
    if (link.kind === "invite") {
      if (await userTable.findUserByEmail(link.email))
        throw new ApiError(400, `${link.email} already has an account.`);
    } else {
      const userPasskeys = await passkeyTable.userPasskeys(link.userID);
      const userHandle = userPasskeys.find((passkey) => passkey.userHandle)?.userHandle;
      if (userHandle) handle = Buffer.from(userHandle);
    }
    const { options, userHandle } = await passkeys.newPasskeyOptions(link.email, handle);
    passkeys.startPending(req, LINK, {
      challenge: options.challenge,
      linkID: link.linkID,
      kind: link.kind,
      email: link.email,
      userID: link.userID,
      userHandle: userHandle.toString("base64url"),
    });
    res.json(options);
  }),
);

// Uses the link (once: useLink's conditional update) in the transaction that
// adds the user or the passkey. A reset then removes the user's other
// passkeys and OAuth grants and, after the commit, signs them out everywhere.
router.post(
  "/api/link/passkey/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, LINK);
    const passkey = await passkeys.checkNewPasskey(req.body, pending);
    const isReset = pending.kind === "reset";

    let user;
    let passkeyID;
    await transactionWrapper(async (connection) => {
      if (!(await passkeyLinkTable.useLink(pending.linkID, connection)))
        throw new ApiError(410, "This link has expired or was already used.", "linkUsed");
      if (isReset) {
        [user] = await userTable.getUser(pending.userID, connection);
        if (!user) throw new ApiError(410, "This link isn't valid any more.", "linkInvalid");
      } else {
        user = await userTable.insertUser(pending.email, connection);
      }
      passkeyID = await passkeyTable.insertPasskey(
        user.userID,
        passkey,
        Buffer.from(pending.userHandle, "base64url"),
        connection,
      );
      if (isReset) {
        await passkeyTable.deleteOtherPasskeys(user.userID, passkeyID, connection);
        await userTable.deleteOAuthRows(user.userID, connection);
      }
    });

    if (isReset) {
      await userTable.endSessions(user.userID);
      closeUserStreams(user.userID);
      // Someone is in, and can make links for the others in Settings > Users
      await endRestoreCode();
    }
    await passkeys.signInSession(req, user, passkeyID);
    res.json({ success: true, userEmail: user.userEmail });
  }),
);

// --- The store app's sign-in (trial) -------------------------------------
// The browser, just signed in, gets a code for the app; the app's web view
// trades it for a session of its own (Services/appSignIn.service.js).

router.post("/api/app-sign-in/code", (req, res) => {
  if (!req.isAuthenticated()) throw new ApiError(401, "Sign in first.");
  const { userID } = req.user;
  const { passkeyID, device } = req.session;
  res.json({ code: appSignIn.createCode(req.body?.challenge, { userID, passkeyID, device }) });
});

router.post(
  "/api/app-sign-in/session",
  asyncHandler(async (req, res) => {
    const { userID, passkeyID, device } = appSignIn.takeCode(req.body?.code, req.body?.verifier);
    const [user] = await userTable.getUser(userID);
    if (!user) throw new ApiError(400, "This account was removed.");
    await passkeys.signInSession(req, user, passkeyID, device);
    res.json({ success: true });
  }),
);

// --- Sign in with another device ------------------------------------------
// The new device starts a request and shows it as a QR code; a device that is
// signed in (or can sign in with a passkey) opens it, answers, and shows a
// code, which finishes the new device's sign-in (Services/deviceSignIn.service.js).
// Finding a request by its short code, and what comes after, need a session
// (Devices.route.js).

router.post("/api/device-sign-in/start", (req, res) => {
  const request = deviceSignIn.startRequest(deviceFrom(req.get("user-agent")), req.ip);
  // Only this session can finish it: whoever sees the QR code has the ID too
  req.session.deviceRequest = request.id;
  res.json(request);
});

router.post("/api/device-sign-in/look", (req, res) => {
  const { device, ip } = deviceSignIn.waitingRequest(req.body?.id);
  res.json({
    device,
    connection: compareConnections(ip, req.ip),
    signedInAs: req.user?.userEmail ?? null,
  });
});

router.post("/api/device-sign-in/refuse", (req, res) => {
  deviceSignIn.refuseRequest(req.body?.id);
  res.json({ ok: true });
});

// Always a passkey, with the fingerprint or screen lock, also when this
// browser is signed in: an unlocked phone someone picks up can't approve
router.post(
  "/api/device-sign-in/approve/options",
  asyncHandler(async (req, res) => {
    const { id } = deviceSignIn.waitingRequest(req.body?.id);
    if (typeof req.body.justOnce !== "boolean") throw new ApiError(400, "justOnce must be true or false");
    const userID = req.user?.userID ?? null;
    const options = await passkeys.signInOptions(userID ? await passkeyTable.userPasskeys(userID) : [], "required");
    passkeys.startPending(req, APPROVAL, {
      challenge: options.challenge,
      userID,
      requireUserVerification: true,
      requestID: id,
      justOnce: req.body.justOnce,
    });
    res.json(options);
  }),
);

router.post(
  "/api/device-sign-in/approve/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, APPROVAL);
    if (typeof req.body?.id !== "string" || req.body.id.length > 255)
      throw new ApiError(400, "Invalid passkey response");
    const passkey = await passkeyTable.findPasskey(req.body.id);
    const signedIn = await passkeys.checkSignIn(req.body, passkey, pending);
    await passkeyTable.recordSignIn(passkey.publicKeyCredentialID, signedIn);

    const { userID, publicKeyCredentialID: passkeyID } = passkey;
    const code = deviceSignIn.approveRequest(pending.requestID, { userID, passkeyID, justOnce: pending.justOnce });
    // The passkey signs this browser in as well, if it wasn't: it can then
    // see whether the code was used, and sign the device out
    if (!req.user) {
      const [user] = await userTable.getUser(userID);
      await passkeys.signInSession(req, user, passkeyID);
    }
    res.json({ code });
  }),
);

router.post(
  "/api/device-sign-in/finish",
  asyncHandler(async (req, res) => {
    const { userID, passkeyID, device } = deviceSignIn.finishRequest(req.session.deviceRequest, req.body?.code);
    const [user] = await userTable.getUser(userID);
    if (!user) throw new ApiError(410, "This account was removed.");
    await passkeys.signInSession(req, user, passkeyID, device);
    res.json({ userEmail: user.userEmail, label: device.label, justOnce: device.until !== null });
  }),
);

router.post("/api/logout", (req, res, next) => {
  req.logout((error) => {
    if (error) return next(error);
    res.json({ ok: true, destination: "/login" });
  });
});

module.exports = router;
