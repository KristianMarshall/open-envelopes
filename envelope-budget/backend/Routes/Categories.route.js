const express = require("express");
const router = express.Router();
const queries = require("../db/queries.js");

router.get("/category", async (req, res) => {
  const categories = await queries.getCategories();
  res.send(categories);
});

module.exports = router;
