// The signed-in user's own passkeys (Your passkeys in Settings > Users): list,
// add (options, then verify), rename, remove. A new passkey gets the user's
// existing WebAuthn user ID, so a password manager keeps one entry per user
// for this site. Removing one signs out the other sessions that signed in
// with it; the last passkey can't be removed.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
const { passkeyTable, userTable } = require("../db/queries");
const passkeys = require("../Services/passkey.service");
const { notePasskey } = require("../Services/deviceSignIn.service");
const { closeSessionStreams } = require("./Events.route");

const ADDITION = "pendingPasskeyAddition";

router.get(
  "/passkeys",
  asyncHandler(async (req, res) => {
    res.send(await passkeyTable.listOwnPasskeys(req.user.userID, req.session.passkeyID));
  }),
);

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

// The browser's answer, plus an optional `credentialName`
router.post(
  "/passkeys/verify",
  asyncHandler(async (req, res) => {
    const pending = passkeys.takePending(req, ADDITION);
    if (pending.userID !== req.user.userID)
      throw new ApiError(400, "The passkey request expired. Try again.");
    const { credentialName = null } = passkeyTable.passkeyFromBody(req.body);
    const passkey = await passkeys.checkNewPasskey(req.body, pending);
    const passkeyID = await passkeyTable.insertPasskey(
      pending.userID,
      passkey,
      Buffer.from(pending.userHandle, "base64url"),
      undefined,
      credentialName,
    );
    // A device signed in with another one now has its own: it no longer
    // depends on the passkey that approved it
    if (req.session.device) {
      req.session.passkeyID = passkeyID;
      req.session.device.hasPasskey = true;
      notePasskey(req.session.device.id, passkeyID);
    }
    res.json({ success: true, passkeyID });
  }),
);

router
  .route("/passkeys/:id")
  .patch(
    asyncHandler(async (req, res) => {
      const passkeyID = parseId(req.params.id, "Invalid passkey ID");
      const row = passkeyTable.passkeyFromBody(req.body);
      if (!("credentialName" in row)) throw new ApiError(400, "credentialName is required.");
      await passkeyTable.renamePasskey(req.user.userID, passkeyID, row);
      res.send({ passkeyID, name: row.credentialName });
    }),
  )
  // Answers what the browser's allAcceptedCredentials signal needs, so a
  // password manager can hide the removed passkey
  .delete(
    asyncHandler(async (req, res) => {
      const passkeyID = parseId(req.params.id, "Invalid passkey ID");
      const credentialIDs = await passkeyTable.deletePasskey(req.user.userID, passkeyID);
      closeSessionStreams(await userTable.endPasskeySessions(passkeyID, req.sessionID));
      const [{ userHandle }] = await passkeyTable.userPasskeys(req.user.userID);
      res.send({
        passkeyID,
        rpID: passkeys.rpID,
        userHandle: userHandle ? Buffer.from(userHandle).toString("base64url") : null,
        credentialIDs,
      });
    }),
  );

module.exports = router;
