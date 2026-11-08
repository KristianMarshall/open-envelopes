const { DateTime } = require("luxon");
const ApiError = require("../../utils/ApiError");
const { parseId } = require("../../utils/common");
const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");
const { createCatTransfer } = require("./CategoryTransfer.queries");

const categoryTableName = "category";
const categoryGroupTableName = "catGroup";

function getCategories() {
  return querySql(`SELECT * FROM ${categoryTableName}
                    ORDER BY catGroupID, categoryID;`);
}

function getCategoryBalance(filterHidden = false) {
  return querySql(`SELECT c.categoryID, c.categoryName, Balance FROM CategoryBalance cB
                    JOIN category c
                    ON c.categoryID = cB.categoryID
                    ${filterHidden ? "WHERE c.categoryHidden = 0" : ""}
                    ORDER BY c.CatGroupID, c.categoryID;`);
}

function createCategory(category, triggeringSessionID) {
  return tableInsert(categoryTableName, category, triggeringSessionID);
}

function updateCategory(category, triggeringSessionID) {
  parseId(category?.categoryID, "Invalid category ID provided.");
  return tableUpdate(
    categoryTableName,
    category,
    "categoryID",
    triggeringSessionID
  );
}

function getCategoryGroups() {
  return querySql(`SELECT * FROM ${categoryGroupTableName};`);
}

async function deleteCategory(body, triggeringSessionID) {
  const id = parseId(body?.id, "Invalid category ID provided.");
  const moveBalance = body.moveBalance;

  //Check category balance
  let category = await querySql(
    `SELECT * FROM CategoryBalance WHERE categoryID = ?;`,
    [id]
  );
  if (!category[0]) throw new ApiError(404, "Category not found");

  if (moveBalance) {
    await createCatTransfer(
      {
        catTranDate: DateTime.now().toISODate(),
        catTranAmt: category[0].Balance,
        catTranMemo: `Balance moved to delete envelope`,
        fromCategoryID: category[0].categoryID,
        toCategoryID: 1, //Available to Budget
      },
      triggeringSessionID
    );
  }

  if (
    category[0]?.Balance !== 0 &&
    category[0]?.Balance !== null &&
    !moveBalance
  )
    throw new ApiError(400, "Cannot delete category with non-zero balance", 10);

  let result;
  try {
    result = await tableDelete(
      categoryTableName,
      "categoryID",
      id,
      triggeringSessionID
    );
  } catch (error) {
    // if the category is referenced by a transaction, set the category as deleted
    if (error.code === "ER_ROW_IS_REFERENCED_2")
      result = await updateCategory(
        {
          categoryID: id,
          categoryDeleted: true,
        },
        triggeringSessionID
      );
    else throw error;
  }
  return result;
}

function createCategoryGroup(catGroup, triggeringSessionID) {
  return tableInsert(categoryGroupTableName, catGroup, triggeringSessionID);
}

function updateCategoryGroup(catGroup, triggeringSessionID) {
  parseId(catGroup?.catGroupID, "Invalid category group ID provided.");
  return tableUpdate(
    categoryGroupTableName,
    catGroup,
    "catGroupID",
    triggeringSessionID
  );
}

module.exports = {
  getCategories,
  getCategoryGroups,
  getCategoryBalance,
  createCategory,
  updateCategory,
  deleteCategory,
  updateCategoryGroup,
  createCategoryGroup,
};
