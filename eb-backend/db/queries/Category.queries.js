const ApiError = require("../../utils/ApiError");
const { parseId, localToday } = require("../../utils/common");
const {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  transactionWrapper,
} = require("../db");
const { createCatTransfer } = require("./CategoryTransfer.queries");
const {
  STARTER_GROUPS,
  starterEnvelopeBodies,
} = require("../../utils/starterBudget");
const {
  pickColumns,
  id,
  date,
  amount,
  flag,
  text,
  nullable,
} = require("../../utils/pickColumns");

const categoryTableName = "category";
const MAX_FORMULA_LENGTH = 500;
const categoryGroupTableName = "catGroup";

/**
 * A budget formula: text that starts with `=`, at most 500 characters. The
 * server only stores it (the browser evaluates it, see categoryBudgetFormula
 * in migration 020).
 */
const budgetFormula = (value, name) => {
  const formula = text(MAX_FORMULA_LENGTH)(value, name);
  if (!formula.startsWith("="))
    throw new ApiError(400, `${name} must start with "=".`);
  return formula;
};

// What a client may set (see pickColumns); anything else in a body is dropped
const categoryColumns = {
  categoryID: id,
  categoryName: text(255, { allowEmpty: false }),
  categoryHidden: flag,
  categoryDeleted: flag,
  categoryBudget: nullable(amount(8)),
  categoryBudgetFormula: nullable(budgetFormula),
  timeOpID: nullable(id),
  // Every envelope is in a group: the pages group their envelope pickers by it
  // and an envelope without one sorts before Available to Budget
  catGroupID: id,
  // The pay's, on Available to Budget (migration 039)
  payDate: nullable(date),
  payBonus: flag,
  payDateAsked: flag,
};

// The built-in "No Group", for an envelope whose group was deleted
const NO_GROUP_ID = 2;

const categoryGroupColumns = {
  catGroupID: id,
  catGroupName: text(255, { allowEmpty: false }),
};

/**
 * Reads an envelope from a request body: a new one needs a name and a group, an
 * update its categoryID. A body that sets the budget without a formula replaces the
 * formula with that number (`categoryBudgetFormula: null`), as typing a number
 * over a formula does in a spreadsheet, so a client that knows nothing of
 * formulas (the Dashboard, the assistant, MCP) can't leave one behind that no
 * longer matches the budget.
 */
const categoryFromBody = (body, isNew) => {
  const row = pickColumns(body, categoryColumns, {
    required: isNew ? ["categoryName", "catGroupID"] : ["categoryID"],
  });
  if (row.categoryBudget !== undefined && row.categoryBudgetFormula === undefined)
    row.categoryBudgetFormula = null;
  return row;
};

/** Reads an envelope group from a request body: a new one needs a name, an update its catGroupID. */
const categoryGroupFromBody = (body, isNew) =>
  pickColumns(body, categoryGroupColumns, {
    required: isNew ? ["catGroupName"] : ["catGroupID"],
  });

function getCategories() {
  return querySql(`SELECT * FROM ${categoryTableName}
                    ORDER BY catGroupID, categoryID;`);
}

/**
 * Every envelope that isn't deleted, with its group, budget, frequency, the
 * budget as a monthly amount (the app's rule: budget * timeOpLength / 12, no
 * frequency means monthly; pay whose extra paycheques are a bonus counts only
 * the paycheques every month has), its balance and the investment account it funds,
 * if any. Leaves out the built-in Account Transfer; includes Available to
 * Budget.
 */
function getEnvelopes() {
  return querySql(`SELECT c.categoryID, c.categoryName, g.catGroupName,
                          c.categoryHidden, c.categoryBudget,
                          c.categoryBudgetFormula, f.timeOpName AS frequency,
                          ROUND(COALESCE(c.categoryBudget, 0) *
                            IF(c.payBonus AND f.timeOpLength IN (26, 52), FLOOR(f.timeOpLength / 12), COALESCE(f.timeOpLength, 12) / 12),
                          2) AS monthlyBudget,
                          c.payDate, c.payBonus,
                          COALESCE(cB.Balance, 0) AS balance,
                          p.portfolioAccountName AS fundsInvestmentAccount
                   FROM category c
                   LEFT JOIN catGroup g ON g.catGroupID = c.catGroupID
                   LEFT JOIN timeOptions f ON f.timeOpID = c.timeOpID
                   LEFT JOIN CategoryBalance cB ON cB.categoryID = c.categoryID
                   LEFT JOIN portfolioAccount p ON p.fundingCategoryID = c.categoryID
                   WHERE c.categoryDeleted = 0 AND c.categoryID <> 2
                   ORDER BY c.catGroupID, c.categoryID;`);
}

/**
 * Whether the budget has envelopes of its own (any besides the two built-in
 * ones). `connection` is a transactionWrapper's, for a check inside one.
 */
async function hasOwnEnvelopes(connection) {
  const [row] = await querySql(
    `SELECT EXISTS (
       SELECT 1 FROM category
       WHERE categoryDeleted = 0 AND categoryID NOT IN (1, 2)
     ) AS found;`,
    [],
    connection
  );
  return Boolean(row.found);
}

function getCategoryBalance(filterHidden = false) {
  return querySql(`SELECT c.categoryID, c.categoryName, Balance FROM CategoryBalance cB
                    JOIN category c
                    ON c.categoryID = cB.categoryID
                    ${filterHidden ? "WHERE c.categoryHidden = 0" : ""}
                    ORDER BY c.CatGroupID, c.categoryID;`);
}

/**
 * Creates an envelope. A given categoryID re-creates a deleted envelope under
 * its old ID (undoing a delete), so transactions and transfers that reference
 * it stay valid. An envelope that was only marked deleted (they are used)
 * comes back with the given values; an ID in use by a live envelope is
 * refused. One whose group was deleted meanwhile (in another tab) comes back
 * in "No Group". Returns the group it is in as `catGroupID`.
 */
async function createCategory(category, triggeringSessionID) {
  if (category.categoryID !== undefined) {
    const [group] = await querySql(
      `SELECT catGroupID FROM ${categoryGroupTableName} WHERE catGroupID = ?;`,
      [category.catGroupID]
    );
    if (!group) category = { ...category, catGroupID: NO_GROUP_ID };
    const [existing] = await querySql(
      `SELECT categoryDeleted FROM ${categoryTableName} WHERE categoryID = ?;`,
      [category.categoryID]
    );
    if (existing && !existing.categoryDeleted)
      throw new ApiError(400, "An envelope with this ID exists.");
    if (existing) {
      const result = await updateCategory(
        { ...category, categoryDeleted: false },
        triggeringSessionID
      );
      return {
        ...result,
        insertId: category.categoryID,
        catGroupID: category.catGroupID,
      };
    }
  }
  const result = await tableInsert(
    categoryTableName,
    category,
    triggeringSessionID
  );
  return { ...result, catGroupID: category.catGroupID };
}

/**
 * Refuses a change that would delete an investment account's funding envelope.
 *
 * @throws {ApiError} 400 when the envelope funds an account.
 */
async function assertNotFunding(categoryID) {
  const [funded] = await querySql(
    `SELECT c.categoryName, p.portfolioAccountName
     FROM portfolioAccount p
     JOIN ${categoryTableName} c ON c.categoryID = p.fundingCategoryID
     WHERE p.fundingCategoryID = ?;`,
    [categoryID]
  );
  if (funded)
    throw new ApiError(
      400,
      `${funded.categoryName} funds ${funded.portfolioAccountName}. Unlink it in Settings > Accounts first.`
    );
}

async function updateCategory(category, triggeringSessionID, connection) {
  parseId(category?.categoryID, "Invalid category ID provided.");
  // A PATCH can set the flag too, which would skip deleteCategory's check
  if (category.categoryDeleted) await assertNotFunding(category.categoryID);
  return tableUpdate(
    categoryTableName,
    category,
    "categoryID",
    triggeringSessionID,
    connection
  );
}

function getCategoryGroups() {
  return querySql(`SELECT * FROM ${categoryGroupTableName};`);
}

async function deleteCategory(body, triggeringSessionID) {
  const categoryID = parseId(body?.id, "Invalid category ID provided.");
  // First: below, the balance may move, and a foreign-key refusal (which this
  // link would cause) turns into a soft delete
  await assertNotFunding(categoryID);
  const moveBalance = body.moveBalance;
  // The transfer's date: the user's local day, the server's clock is UTC
  const today = moveBalance ? localToday(body.today) : undefined;

  //Check category balance
  let category = await querySql(
    `SELECT * FROM CategoryBalance WHERE categoryID = ?;`,
    [categoryID]
  );
  if (!category[0]) throw new ApiError(404, "Category not found");

  if (
    category[0]?.Balance !== 0 &&
    category[0]?.Balance !== null &&
    !moveBalance
  )
    throw new ApiError(400, "Cannot delete category with non-zero balance", 10);

  let transferID; // the balance transfer's ID, for the response
  let result;
  // The transfer and the delete (or the soft delete) succeed together
  await transactionWrapper(async (connection) => {
    if (moveBalance) {
      const transfer = await createCatTransfer(
        {
          catTranDate: today,
          catTranAmt: category[0].Balance,
          catTranMemo: `Balance moved to delete envelope`,
          fromCategoryID: category[0].categoryID,
          toCategoryID: 1, //Available to Budget
        },
        triggeringSessionID,
        connection
      );
      transferID = transfer.insertId;
    }

    try {
      result = await tableDelete(
        categoryTableName,
        "categoryID",
        categoryID,
        triggeringSessionID,
        connection
      );
    } catch (error) {
      // A refused statement leaves the InnoDB transaction open (only that
      // statement is rolled back), so the transfer stays and we go on.
      // if the category is referenced by a transaction, set the category as deleted
      if (error.code === "ER_ROW_IS_REFERENCED_2")
        result = await updateCategory(
          {
            categoryID,
            categoryDeleted: true,
          },
          triggeringSessionID,
          connection
        );
      else throw error;
    }
  });
  return { ...result, transferID };
}

/** Creates a group. A given catGroupID re-creates a deleted one under its old ID (undoing a delete); an ID in use is refused. */
async function createCategoryGroup(catGroup, triggeringSessionID) {
  if (catGroup.catGroupID !== undefined) {
    const [existing] = await querySql(
      `SELECT catGroupID FROM ${categoryGroupTableName} WHERE catGroupID = ?;`,
      [catGroup.catGroupID]
    );
    if (existing)
      throw new ApiError(400, "An envelope group with this ID exists.");
  }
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

/**
 * Deletes an envelope group. Only an empty one: envelopes that are only marked
 * deleted are moved to "No Group" first (the foreign key would refuse otherwise).
 */
async function deleteCategoryGroup(catGroupID, triggeringSessionID) {
  parseId(catGroupID, "Invalid category group ID provided.");
  // "Built-in" holds Available to Budget and Account Transfer; "No Group" is
  // where envelopes go without one
  if (Number(catGroupID) <= NO_GROUP_ID)
    throw new ApiError(400, "The built-in groups can't be deleted.");
  let result;
  await transactionWrapper(async (connection) => {
    const [group] = await querySql(
      `SELECT catGroupID FROM ${categoryGroupTableName} WHERE catGroupID = ?;`,
      [catGroupID],
      connection
    );
    if (!group) throw new ApiError(404, "Envelope group not found.");
    const [{ envelopes }] = await querySql(
      `SELECT COUNT(*) AS envelopes FROM ${categoryTableName}
        WHERE catGroupID = ? AND categoryDeleted = 0;`,
      [catGroupID],
      connection
    );
    if (envelopes > 0)
      throw new ApiError(
        400,
        "Move or delete the envelopes in this group first."
      );
    await querySql(
      `UPDATE ${categoryTableName} SET catGroupID = ? WHERE catGroupID = ?;`,
      [NO_GROUP_ID, catGroupID],
      connection
    );
    result = await tableDelete(
      categoryGroupTableName,
      "catGroupID",
      catGroupID,
      triggeringSessionID,
      connection
    );
  });
  return result;
}

/**
 * Adds the starter groups and envelopes (utils/starterBudget.js) in one
 * transaction, each envelope read as a POST body is; their SSE events go out
 * after the commit. Only into a budget with no envelopes of its own.
 *
 * @returns {Promise<{ groups: object[], envelopes: object[] }>} the rows as
 *   saved, with their IDs (the page's undo step)
 * @throws {ApiError} 400 when the budget already has envelopes
 */
async function createStarterEnvelopes(triggeringSessionID) {
  const groups = [];
  const envelopes = [];
  await transactionWrapper(async (connection) => {
    // Available to Budget's row as a lock, so two clicks can't both add the set
    await querySql(
      `SELECT categoryID FROM ${categoryTableName} WHERE categoryID = 1 FOR UPDATE;`,
      [],
      connection
    );
    if (await hasOwnEnvelopes(connection))
      throw new ApiError(400, "The budget already has envelopes.");
    const [frequencyIDs] = await querySql(
      `SELECT (SELECT timeOpID FROM timeOptions WHERE timeOpLength = 12 LIMIT 1) AS monthly,
              (SELECT timeOpID FROM timeOptions WHERE timeOpLength = 1 LIMIT 1) AS yearly;`,
      [],
      connection
    );
    for (const group of STARTER_GROUPS) {
      const catGroup = categoryGroupFromBody({ catGroupName: group.name }, true);
      const { insertId: catGroupID } = await tableInsert(
        categoryGroupTableName,
        catGroup,
        triggeringSessionID,
        connection
      );
      groups.push({ ...catGroup, catGroupID });
      for (const body of starterEnvelopeBodies(group, catGroupID, frequencyIDs)) {
        const category = categoryFromBody(body, true);
        const { insertId: categoryID } = await tableInsert(
          categoryTableName,
          category,
          triggeringSessionID,
          connection
        );
        envelopes.push({ ...category, categoryID });
      }
    }
  });
  return { groups, envelopes };
}

module.exports = {
  categoryFromBody,
  categoryGroupFromBody,
  getCategories,
  getEnvelopes,
  hasOwnEnvelopes,
  getCategoryGroups,
  getCategoryBalance,
  createCategory,
  updateCategory,
  deleteCategory,
  updateCategoryGroup,
  createCategoryGroup,
  deleteCategoryGroup,
  createStarterEnvelopes,
};
