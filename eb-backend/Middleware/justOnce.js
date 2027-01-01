// "Just this once" (Services/deviceSignIn.service.js): a session that ends at a
// set time however much it is used, and that can't be turned into a longer
// one: no passkeys, links, connected apps or restores.
const ApiError = require("../utils/ApiError");

/** When this session ends however much it is used, or null for an ordinary one */
const endOfJustOnce = (req) => req.session?.device?.until ?? null;

/** Ends the session once its time is over; the request goes on signed out */
function endJustOnce(req, res, next) {
  const end = endOfJustOnce(req);
  if (end === null || Date.now() < end) return next();
  // Also forgets the session's data (passport makes a new, empty session)
  req.logout((error) => next(error));
}

/** Refuses what would outlast a session that is just for once */
function notJustOnce(req, res, next) {
  if (endOfJustOnce(req) === null) return next();
  throw new ApiError(403, "You signed in here just this once. Do this on one of your own devices.");
}

module.exports = { endOfJustOnce, endJustOnce, notJustOnce };
