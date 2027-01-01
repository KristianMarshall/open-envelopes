// Send feedback (Components/Feedback in the frontend; docs/code/feedback.md).
// GET answers { enabled, from, budget }: whether this install sends comments
// to the team, and who the form says they are from. POST { kind, message,
// page, app, error?, answer? } sends one (`answer`: the assistant's, when it is
// reported); who it is from is the signed-in user, not something the form says.
const express = require("express");
const router = express.Router();
const { rateLimit } = require("express-rate-limit");
const { asyncHandler } = require("../Middleware");
const { userTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { KINDS } = require("../utils/feedbackIssue");
const { pickColumns, text } = require("../utils/pickColumns");
const { feedbackEnabled, budgetName, sendFeedback } = require("../Services/feedback.service");

// Each comment is an issue and an email to whoever watches the repository
const feedbackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

const kind = (value) => {
  if (!Object.hasOwn(KINDS, value)) throw new ApiError(400, `kind must be ${Object.keys(KINDS).join(", ")}.`);
  return value;
};

const emailOf = async (req) => (await userTable.getUser(req.user.userID))[0].userEmail;

router
  .route("/feedback")
  .get(
    asyncHandler(async (req, res) => {
      res.json({ enabled: feedbackEnabled(), from: await emailOf(req), budget: budgetName() });
    }),
  )
  .post(
    feedbackLimiter,
    asyncHandler(async (req, res) => {
      const feedback = pickColumns(
        req.body,
        {
          kind,
          message: text(5000, { allowEmpty: false }),
          page: text(200),
          app: text(200),
          error: text(1000),
          answer: text(5000),
        },
        { required: ["kind", "message", "page", "app"] },
      );
      await sendFeedback(feedback, await emailOf(req));
      res.json({ sent: true });
    }),
  );

module.exports = router;
