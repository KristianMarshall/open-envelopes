/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable("transaction", (table) => {
    table.increments("transactionID").primary();
    table.date("transactionDate").notNullable();
    table.decimal("transactionAmt", 8, 2).notNullable();
    table.date("transactionMemo");
    table.boolean("transactionPending").notNullable().defaultTo(false);

    table.integer("categoryID").unsigned().notNullable();
    table.foreign("categoryID").references("category.categoryID");

    table.integer("accountID").unsigned().notNullable();
    table.foreign("accountID").references("account.accountID");

    table.integer("vendorID").unsigned().notNullable();
    table.foreign("vendorID").references("vendor.vendorID");
    table.timestamps(true, true);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists("transaction");
};
