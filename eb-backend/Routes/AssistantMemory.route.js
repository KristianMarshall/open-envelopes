// The assistant's memory notes, for Settings > Assistant > Memory: read the
// notes and the memory switch, turn memory on or off, edit, share or delete a
// note (`memoryShared`: the household's or the user's own). Notes are made by
// the assistant (the remember tool), not here. A user sees and changes the
// household's notes and their own; another user's personal note answers 404.
// See db/queries/AssistantMemory.queries.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const { assistantMemoryTable } = require("../db/queries");
const { parseId } = require("../utils/common");

const noteID = (value) => parseId(value, "Invalid note ID.");

router
  .route("/assistant/memory")
  .get(
    asyncHandler(async (req, res) => {
      const { userID } = req.user;
      res.send({
        enabled: await assistantMemoryTable.getMemoryEnabled(userID),
        notes: await assistantMemoryTable.listMemory(userID),
      });
    }),
  )
  .patch(
    asyncHandler(async (req, res) => {
      res.send(
        await assistantMemoryTable.setMemoryEnabled(req.user.userID, req.body?.enabled),
      );
    }),
  );

router
  .route("/assistant/memory/:id")
  .patch(
    asyncHandler(async (req, res) => {
      const id = noteID(req.params.id);
      const row = assistantMemoryTable.memoryFromBody(req.body, false);
      res.send(await assistantMemoryTable.updateMemory(req.user.userID, id, row));
    }),
  )
  .delete(
    asyncHandler(async (req, res) => {
      const id = noteID(req.params.id);
      res.send(await assistantMemoryTable.deleteMemory(req.user.userID, id));
    }),
  );

module.exports = router;
