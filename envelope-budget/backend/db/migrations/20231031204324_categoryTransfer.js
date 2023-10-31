/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable("categoryTransfer", (table) => {
    table.increments("catTranID").primary();
    table.date("catTranDate").notNullable();
    table.decimal("catTranAmt", 8, 2).notNullable();
    table.date("catTranMemo");

    table.integer("fromCategoryID").unsigned().notNullable();
    table.foreign("fromCategoryID").references("category.fromCategoryID");

    table.integer("toCategoryID").unsigned().notNullable();
    table.foreign("toCategoryID").references("category.toCategoryID");

    table.timestamps(true, true);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists("categoryTransfer");
};
