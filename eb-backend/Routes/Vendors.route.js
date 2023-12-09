const express = require("express");
const router = express.Router();
const { vendorTable } = require("../db/queries/index.js");

router
  .route("/vendor")
  .get(async (req, res) => {
    const vendors = await vendorTable.getVendors();
    res.send(vendors);
  })
  .post(async (req, res, next) => {
    try {
      const result = await vendorTable.createVendor(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  });

module.exports = router;
