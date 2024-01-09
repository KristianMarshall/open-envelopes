const express = require("express");
const router = express.Router();
const { catTransferTable } = require("../db/queries/index.js");

router
  .route("/envelope-transfer")
  .get(async (req, res, next) => {
    try {
      const catTransfers = await catTransferTable.getCatTransfers(
        req.query.page && parseInt(req.query.page),
        req.query.take && parseInt(req.query.take)
      );
      res.send(catTransfers);
    } catch (error) {
      error.status = 400;
      next(error);
    }
  })
  .post(async (req, res, next) => {
    try {
      const catTransfer = await catTransferTable.createCatTransfer(req.body);
      res.send(catTransfer);
    } catch (error) {
      error.status = 400;
      next(error);
    }
  })
  .patch(async (req, res, next) => {
    try {
      const catTransfer = await catTransferTable.updateCatTransfer(req.body);
      res.send(catTransfer);
    } catch (error) {
      error.status = 400;
      next(error);
    }
  })
  .delete(async (req, res, next) => {
    try {
      if (req.body.id === undefined || isNaN(req.body.id))
        throw new ApiError(400, "Invalid Category Transfer ID provided.");

      const result = await catTransferTable.deleteCatTransfer(req.body.id);

      if (result.affectedRows === 0)
        throw new ApiError(400, "Category Transfer not found.");

      res.send(result);
    } catch (error) {
      next(error);
    }
  });

router
  .route("/envelope-transfer/autoTransfer")
  .get(async (req, res, next) => {
    try {
      const catTransfer = await catTransferTable.autoCatTransfer();
      res.send(catTransfer);
    } catch (error) {
      error.status = 500;
      next(error);
    }
  })
  .post(async (req, res, next) => {
    try {
      const catTransfer = await catTransferTable.autoCatTransferInsert();
      res.send(catTransfer);
    } catch (error) {
      error.status = 500;
      next(error);
    }
  });

module.exports = router;
