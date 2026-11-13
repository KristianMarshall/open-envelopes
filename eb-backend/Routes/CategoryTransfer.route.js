const express = require("express");
const router = express.Router();
const { catTransferTable } = require("../db/queries");
const ApiError = require("../utils/ApiError");
const { parseId, parseIdList } = require("../utils/common");
const { asyncHandler } = require("../Middleware");

router
  .route("/envelope-transfer")
  .get(
    asyncHandler(async (req, res) => {
      const catTransfers = await catTransferTable.getCatTransfers(
        req.query.page && parseInt(req.query.page),
        req.query.take && parseInt(req.query.take)
      );
      res.send(catTransfers);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const catTransfer = await catTransferTable.createCatTransfer(
        catTransferTable.catTransferFromBody(req.body, true),
        req.eventSourceID
      );
      res.send(catTransfer);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const catTransfer = await catTransferTable.updateCatTransfer(
        catTransferTable.catTransferFromBody(req.body, false),
        req.eventSourceID
      );
      res.send(catTransfer);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      // { ids: [...] } deletes several in one go (all or nothing)
      if (req.body?.ids !== undefined) {
        const ids = parseIdList(
          req.body.ids,
          "Invalid Category Transfer IDs provided."
        );
        res.send(
          await catTransferTable.deleteCatTransfers(ids, req.eventSourceID)
        );
        return;
      }

      const id = parseId(
        req.body?.id,
        "Invalid Category Transfer ID provided."
      );

      const result = await catTransferTable.deleteCatTransfer(
        id,
        req.eventSourceID
      );

      if (result.affectedRows === 0)
        throw new ApiError(400, "Category Transfer not found.");

      res.send(result);
    })
  );

router
  .route("/envelope-transfer/autoTransfer")
  .get(
    asyncHandler(async (req, res) => {
      const catTransfer = await catTransferTable.autoCatTransfer(
        req.query.date
      );
      res.send(catTransfer);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const catTransfer = await catTransferTable.autoCatTransferInsert(
        req.body?.date,
        req.eventSourceID
      );
      res.send(catTransfer);
    })
  );

module.exports = router;
