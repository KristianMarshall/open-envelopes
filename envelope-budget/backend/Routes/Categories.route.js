const express = require("express");
const router = express.Router();
const { categoryTable } = require("../db/queries/index.js");

router
  .route("/category")
  .get(async (req, res) => {
    const categories = await categoryTable.getCategories();
    res.send(categories);
  })
  .post(async (req, res, next) => {
    try {
      const result = await categoryTable.createCategory(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  })
  .patch(async (req, res, next) => {
    try {
      const result = await categoryTable.updateCategory(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  });

router.get("/category/group", async (req, res) => {
  const categories = await categoryTable.getCategoryGroups();
  res.send(categories);
});

module.exports = router;
