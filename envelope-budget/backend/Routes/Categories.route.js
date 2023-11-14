const express = require("express");
const router = express.Router();
const { categoryTable } = require("../db/queries/index.js");

router.get("/category", async (req, res) => {
  const categories = await categoryTable.getCategories();
  res.send(categories);
});

router.get("/category/group", async (req, res) => {
  const categories = await categoryTable.getCategoryGroups();
  res.send(categories);
});

module.exports = router;
