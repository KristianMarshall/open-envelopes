// Settings > Users: the household that shares the budget. Any signed-in user
// can list the users, remove another one, and make one-time links: an invite
// (a new user) or a reset (a new passkey for an existing user, whose old ones
// then stop working). A link's token is in the create answer only; the page
// builds the URL. Links are opened through the link routes in Auth.route.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
const { userTable, passkeyLinkTable } = require("../db/queries");
const { closeUserStreams } = require("./Events.route");

router.get(
  "/users",
  asyncHandler(async (req, res) => {
    res.send(await userTable.listUsers(req.user.userID));
  }),
);

router.post(
  "/users/invites",
  asyncHandler(async (req, res) => {
    const { userEmail } = passkeyLinkTable.inviteFromBody(req.body);
    if (await userTable.findUserByEmail(userEmail))
      throw new ApiError(400, `${userEmail} already has an account.`);
    if (await passkeyLinkTable.hasOpenInvite(userEmail))
      throw new ApiError(400, `${userEmail} already has an open invite. Cancel it first.`);
    res.send(
      await passkeyLinkTable.createLink({
        kind: "invite",
        email: userEmail,
        createdBy: req.user.userID,
      }),
    );
  }),
);

router.get(
  "/users/links",
  asyncHandler(async (req, res) => {
    res.send(await passkeyLinkTable.listOpenLinks());
  }),
);

router.delete(
  "/users/links/:id",
  asyncHandler(async (req, res) => {
    const linkID = parseId(req.params.id, "Invalid link ID");
    await passkeyLinkTable.cancelLink(linkID);
    res.send({ linkID });
  }),
);

// A new reset link replaces the user's earlier open one
router.post(
  "/users/:id/reset",
  asyncHandler(async (req, res) => {
    const userID = parseId(req.params.id, "Invalid user ID");
    if (userID === req.user.userID)
      throw new ApiError(400, "You are signed in: add a passkey under Your passkeys instead.");
    if (!(await userTable.userExists(userID))) throw new ApiError(404, "User not found");
    await passkeyLinkTable.cancelResetLinks(userID);
    res.send(
      await passkeyLinkTable.createLink({ kind: "reset", userID, createdBy: req.user.userID }),
    );
  }),
);

// The removed user is signed out everywhere at once
router.delete(
  "/users/:id",
  asyncHandler(async (req, res) => {
    const userID = parseId(req.params.id, "Invalid user ID");
    await userTable.removeUser(req.user.userID, userID);
    await userTable.endSessions(userID);
    closeUserStreams(userID);
    res.send({ userID });
  }),
);

module.exports = router;
