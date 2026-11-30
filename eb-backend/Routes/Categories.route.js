const express = require("express");
const router = express.Router();
const { categoryTable } = require("../db/queries");
const { asyncHandler } = require("../Middleware");

router
  .route("/")
  .get(
    asyncHandler(async (req, res) => {
      const categories = await categoryTable.getCategories();
      res.send(categories);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await categoryTable.createCategory(
        categoryTable.categoryFromBody(req.body, true),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const result = await categoryTable.updateCategory(
        categoryTable.categoryFromBody(req.body, false),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const result = await categoryTable.deleteCategory(
        req.body,
        req.eventSourceID
      );
      res.send(result);
    })
  );

router
  .route("/group")
  .get(
    asyncHandler(async (req, res) => {
      const categories = await categoryTable.getCategoryGroups();
      res.send(categories);
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      const result = await categoryTable.createCategoryGroup(
        categoryTable.categoryGroupFromBody(req.body, true),
        req.eventSourceID
      );
      res.send(result);
    })
  )
  .patch(
    asyncHandler(async (req, res, next) => {
      try {
        const result = await categoryTable.updateCategoryGroup(
          categoryTable.categoryGroupFromBody(req.body, false),
          req.eventSourceID
        );
        res.send(result);
      } catch (error) {
        next(error);
      }
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const result = await categoryTable.deleteCategoryGroup(
        req.body?.catGroupID,
        req.eventSourceID
      );
      res.send(result);
    })
  );

// The getting-started checklist's starter envelopes, into a budget with none
router.post(
  "/starter",
  asyncHandler(async (req, res) => {
    res.send(await categoryTable.createStarterEnvelopes(req.eventSourceID));
  })
);

router.get(
  "/balance",
  asyncHandler(async (req, res) => {
    const filterHidden = req.query.filterHidden === "true";
    const categories = await categoryTable.getCategoryBalance(filterHidden);
    res.send(categories);
  })
);

// Only /category/... answers (the router is mounted at /api by Routes/index.js)
const categoryRoutes = express.Router();
categoryRoutes.use("/category", router);

module.exports = categoryRoutes;
