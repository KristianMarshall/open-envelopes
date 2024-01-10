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
      const result = await vendorTable.createVendor(req.body);
      res.send(result);
    })
  );

module.exports = router;
