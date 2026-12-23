const express = require("express");
const router = express.Router();
const { userTable, passkeyTable } = require("../db/queries/index.js");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const passkeys = require("../Services/passkey.service");
const { archiveDeletedBackups } = require("../Services/backups.service");
const { closeUserStreams } = require("./Events.route");

const DELETION = "pendingAccountDeletion";

router.use("/user", router);

router.route("/").get(
  asyncHandler(async (req, res) => {
    const user = await userTable.getUser(req.user.userID);
    res.send(user);
  })
);

// The signed-in user's colours (Settings > Display and updates)
router.route("/theme").patch(
  asyncHandler(async (req, res) => {
    const row = userTable.themeFromBody(req.body);
    res.send(await userTable.setUserTheme(req.user.userID, row));
  })
);

// The signed-in user's getting-started flags: opened once, hidden, welcomed
router.route("/getting-started").patch(
  asyncHandler(async (req, res) => {
    const row = userTable.gettingStartedFromBody(req.body);
    res.send(await userTable.setGettingStarted(req.user.userID, row));
  })
);

// Deleting your own account (docs/features/account-deletion.md), confirmed with
// one of your passkeys. The verify body is the browser's answer plus
// `deleteBudget`: true from the last person in the household, whose whole
// budget goes too. Answers what the browser's signal needs to hide the
// passkeys (signalAcceptedPasskeys).
router.post(
  "/delete/options",
  asyncHandler(async (req, res) => {
    const { userID } = req.user;
    const options = await passkeys.signInOptions(await passkeyTable.userPasskeys(userID));
    passkeys.startPending(req, DELETION, { challenge: options.challenge, userID });
    res.json(options);
  }),
);

router.post(
  "/delete/verify",
  asyncHandler(async (req, res) => {
    const { userID } = req.user;
    const pending = passkeys.takePending(req, DELETION);
    if (pending.userID !== userID) throw new ApiError(400, "The passkey request expired. Try again.");
    if (typeof req.body?.id !== "string" || typeof req.body.deleteBudget !== "boolean")
      throw new ApiError(400, "Send the passkey's answer and deleteBudget (true or false).");
    const { deleteBudget } = req.body;
    const passkey = await passkeyTable.findPasskey(req.body.id);
    // Not the 401 of a failed sign-in: the page would take it for a session that ended
    const signedIn = await passkeys.checkSignIn(req.body, passkey, pending).catch((error) => {
      throw error.status === 401 ? new ApiError(400, error.message) : error;
    });
    await passkeyTable.recordSignIn(passkey.publicKeyCredentialID, signedIn);

    await userTable.deleteOwnAccount(userID, deleteBudget);
    // This request's session too, or it would be saved again as it ends
    await new Promise((resolve, reject) => req.session.destroy((error) => (error ? reject(error) : resolve())));
    await userTable.endSessions(userID);
    closeUserStreams(userID);
    // The account is gone either way; the next start asks again
    if (deleteBudget)
      await archiveDeletedBackups(await userTable.getBudgetDeletedAt()).catch((error) =>
        console.error("Asking to put the backups away failed:", error.message),
      );
    res.json({
      deletedBudget: deleteBudget,
      rpID: passkeys.rpID,
      userHandle: passkey.userHandle ? Buffer.from(passkey.userHandle).toString("base64url") : null,
      credentialIDs: [],
    });
  }),
);

module.exports = router;
