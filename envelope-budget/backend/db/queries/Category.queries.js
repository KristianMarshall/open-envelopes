const { querySql, tableInsert, tableUpdate, tableDelete } = require("../db");

const categoryTableName = "category";
const categoryGroupTableName = "catGroup";

function getCategories() {
  return querySql(`SELECT * FROM ${categoryTableName}
                    ORDER BY catGroupID, categoryID;`);
}

function createCategory(category) {
  return tableInsert(categoryTableName, category);
}

function updateCategory(category) {
  return tableUpdate(categoryTableName, category, "categoryID");
}

function getCategoryGroups() {
  return querySql(`SELECT * FROM ${categoryGroupTableName};`);
}

async function deleteCategory(id) {
  let result;
  try {
    result = await tableDelete(categoryTableName, "categoryID", id);
  } catch (error) {
    // if the category is referenced by a transaction, set the category as deleted
    if (error.code === "ER_ROW_IS_REFERENCED_2")
      result = await updateCategory({
        categoryID: id,
        categoryDeleted: true,
      });
    else throw error;
  }
  return result;
}

function updateCategoryGroup(catGroup) {
  return tableUpdate(categoryGroupTableName, catGroup, "catGroupID");
}

module.exports = {
  getCategories,
  getCategoryGroups,
  createCategory,
  updateCategory,
  deleteCategory,
  updateCategoryGroup,
};
