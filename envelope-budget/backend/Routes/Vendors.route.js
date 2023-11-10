const express = require("express");
const router = express.Router();
const { vendorTable } = require("../db/queries/index.js");

router.get("/vendor", async (req, res) => {
  const vendors = await vendorTable.getVendors();
  res.send(vendors);
});

module.exports = router;
