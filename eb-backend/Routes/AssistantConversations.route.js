// The assistant's saved conversations (the chat route saves them): list,
// open, rename and delete, all scoped to the signed-in user. A conversation
// of another user answers 404, like one that doesn't exist.
// See db/queries/AssistantConversation.queries.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const { assistantConversationTable } = require("../db/queries");

const { conversationID, conversationTitle } = assistantConversationTable;

router.get(
  "/assistant/conversations",
  asyncHandler(async (req, res) => {
    res.send(await assistantConversationTable.listConversations(req.user.userID));
  }),
);

router
  .route("/assistant/conversations/:id")
  .get(
    asyncHandler(async (req, res) => {
      res.send(
        await assistantConversationTable.getConversation(
          req.user.userID,
          conversationID(req.params.id),
        ),
      );
    }),
  )
  .patch(
    asyncHandler(async (req, res) => {
      const id = conversationID(req.params.id);
      const title = conversationTitle(req.body?.title);
      await assistantConversationTable.renameConversation(req.user.userID, id, title);
      res.send({ id, title });
    }),
  )
  .delete(
    asyncHandler(async (req, res) => {
      const id = conversationID(req.params.id);
      await assistantConversationTable.deleteConversation(req.user.userID, id);
      res.send({ id });
    }),
  );

module.exports = router;
