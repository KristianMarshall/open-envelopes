// The signed-in side of "Sign in with another device": finding a request by
// the short code the new device shows, seeing whether its 6-digit code was
// used, and the devices signed in this way (Settings > Users), which can be
// signed out. Asking and approving are in Auth.route.js.
const express = require("express");
const router = express.Router();
const { asyncHandler, notJustOnce } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { userTable, passkeyTable } = require("../db/queries");
const deviceSignIn = require("../Services/deviceSignIn.service");
const { closeSessionStreams } = require("./Events.route");

router.get(
  "/devices",
  asyncHandler(async (req, res) => {
    const { device } = req.session;
    res.send({
      justOnceUntil: device?.until ? new Date(device.until).toISOString() : null,
      devices: await userTable.listDevices(req.user.userID, device?.id),
    });
  }),
);

router.post("/devices/find", (req, res) => {
  res.send({ id: deviceSignIn.findShortCode(req.body?.shortCode) });
});

// For the page that shows the 6-digit code: "approved" until it is typed,
// then "used" with the device's ID
router.get("/devices/requests/:id", (req, res) => {
  const request = deviceSignIn.findRequest(req.params.id);
  if (Number(request.userID) !== Number(req.user.userID)) throw new ApiError(404, "This request has expired.");
  res.send({ status: request.status, deviceID: request.deviceID ?? null });
});

// Signs the device out, and removes the passkey it saved since: within the
// hour after it signed in, when the person may have found it wasn't them
router.delete(
  "/devices/:id",
  notJustOnce,
  asyncHandler(async (req, res) => {
    const { userID } = req.user;
    const deviceID = req.params.id;
    const ended = await userTable.endDeviceSessions(userID, deviceID);
    const passkeyID = deviceSignIn.savedPasskey(deviceID);
    const own = passkeyID && (await passkeyTable.userPasskeys(userID)).some((passkey) => passkey.publicKeyCredentialID === passkeyID);
    if (own) {
      await passkeyTable.deletePasskey(userID, passkeyID);
      ended.push(...(await userTable.endPasskeySessions(passkeyID, req.sessionID)));
    }
    closeSessionStreams(ended);
    if (ended.length === 0 && !own) throw new ApiError(404, "That device is signed out already.");
    res.send({ deviceID });
  }),
);

module.exports = router;
