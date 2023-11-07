/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.seed = async function (knex) {
  await knex("transaction").del();
  await knex("category").del();
  await knex("account").del();
  await knex("catGroup").del();
  await knex("timeOptions").del();

  //Accounts
  await knex("account").insert([
    { accountID: 1, accountName: "Spending" },
    { accountID: 2, accountName: "Savings" },
    { accountID: 3, accountName: "Cash" },
  ]);

  //Category Groups
  await knex("catGroup").insert([
    { catGroupID: 1, catGroupName: "Built-in" },
    { catGroupID: 2, catGroupName: "Expenses" },
    { catGroupID: 3, catGroupName: "Spending Money" },
    { catGroupID: 4, catGroupName: "Bills" },
    { catGroupID: 5, catGroupName: "Cat Bills" },
    { catGroupID: 6, catGroupName: "Long-Term Funds" },
    { catGroupID: 7, catGroupName: "Giving" },
  ]);

  //Time Options
  await knex("timeOptions").insert([
    { timeOpID: 1, timeOpLength: 1, timeOpName: "Yearly" },
    { timeOpID: 2, timeOpLength: 12, timeOpName: "Monthly" },
    { timeOpID: 3, timeOpLength: 26, timeOpName: "Bi-Weekly" },
    { timeOpID: 4, timeOpLength: 52, timeOpName: "Weekly" },
    { timeOpID: 5, timeOpLength: 365, timeOpName: "Daily" },
  ]);

  //Categories
  await knex("category").insert([
    {
      categoryID: 1,
      categoryName: "Available to Budget",
      categoryBudget: 0,
      timeOpId: 2,
      catGroupId: 1,
    },
    {
      categoryID: 2,
      categoryName: "Account Transfer",
      catGroupId: 1,
    },
    {
      categoryName: "Dining Out",
      categoryBudget: 100,
      timeOpId: 3,
      catGroupId: 2,
    },
    {
      categoryName: "Groceries",
      categoryBudget: 200,
      timeOpId: 3,
      catGroupId: 2,
    },
    {
      categoryName: "Rent",
      categoryBudget: 1066.72,
      timeOpId: 3,
      catGroupId: 2,
    },
    {
      categoryName: "Electric Bill",
      categoryBudget: 150,
      timeOpId: 2,
      catGroupId: 4,
    },
  ]);

  //Transactions
  await knex("transaction").insert([
    {
      transactionDate: "2023-11-01",
      transactionAmt: 2000,
      transactionMemo: "Start of Budget",
      categoryID: 1,
      accountID: 1,
    },
    {
      transactionDate: "2023-11-01",
      transactionAmt: 8000,
      transactionMemo: "Start of Budget",
      categoryID: 1,
      accountID: 2,
    },
  ]);
};
