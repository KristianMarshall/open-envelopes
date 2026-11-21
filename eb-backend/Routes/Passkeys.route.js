// The signed-in user's own passkeys: adding one (options, then verify). A new
// passkey gets the user's existing WebAuthn user ID, so a password manager
// keeps one entry per user for this site.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { passkeyTable } = require("../db/queries");
const passkeys = require("../Services/passkey.service");

const ADDITION = "pendingPasskeyAddition";

router.post(
  "/passkeys/options",
  asyncHandler(async (req, res) => {
    const userPasskeys = await passkeyTable.userPasskeys(req.user.userID);
    const handle = userPasskeys.find((passkey) => passkey.userHandle)?.userHandle;
    const { options, userHandle } = await passkeys.newPasskeyOptions(
      req.user.userEmail,
      handle ? Buffer.from(handle) : undefined,
      userPasskeys,
    );
    passkeys.startPending(req, ADDITION, {
      challenge: options.challenge,
      userID: req.user.userID,
      userHandle: userHandle.toString("base64url"),
    });
    res.json(options);
  }),
);

router.post(
  "/passkeys/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, ADDITION);
    if (pending.userID !== req.user.userID)
      throw new ApiError(400, "The passkey request expired. Try again.");
    const passkey = await passkeys.checkNewPasskey(req.body, pending);
    await passkeyTable.insertPasskey(
      pending.userID,
      passkey,
      Buffer.from(pending.userHandle, "base64url"),
    );
    res.json({ success: true });
  }),
);

module.exports = router;
