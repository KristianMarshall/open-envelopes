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
  })
  .delete(async (req, res, next) => {
    try {
      const result = await categoryTable.deleteCategory(req.body.id);
      res.send(result);
    } catch (error) {
      next(error);
    }
  });

router
  .route("/category/group")
  .get(async (req, res) => {
    const categories = await categoryTable.getCategoryGroups();
    res.send(categories);
  })
  .patch(async (req, res, next) => {
    try {
      const result = await categoryTable.updateCategoryGroup(req.body);
      res.send(result);
    } catch (error) {
      next(error);
    }
  });

module.exports = router;
