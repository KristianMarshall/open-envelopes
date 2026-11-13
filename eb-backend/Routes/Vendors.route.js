const express = require("express");
const router = express.Router();
const { vendorTable } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

router
  .route("/vendor")
  .get(
    asyncHandler(async (req, res) => {
      const vendors = await vendorTable.getVendors();
      res.send(vendors);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await vendorTable.createVendor(
        vendorTable.vendorFromBody(req.body, true),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await vendorTable.updateVendor(
        vendorTable.vendorFromBody(req.body, false),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const result = await vendorTable.deleteVendor(
        req.body?.vendorID,
        req.eventSourceID
      );
      res.send(result);
    })
  );

module.exports = router;
