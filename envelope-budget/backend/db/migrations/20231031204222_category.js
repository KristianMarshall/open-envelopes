/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.up = function (knex) {
  return knex.schema.createTable("category", (table) => {
    table.increments("categoryID").primary();
    table.string("categoryName").notNullable();
    table.boolean("categoryHidden").notNullable().defaultTo(false);
    table.decimal("categoryBudget", 8, 2).defaultTo(0);
    table.date("categoryDate");

    table.integer("timeOpID").unsigned().notNullable();
    table.foreign("timeOpID").references("timeOptions.timeOpID");

    table.integer("catGroupID").unsigned().notNullable();
    table.foreign("catGroupID").references("catGroup.catGroupID");
    table.timestamps(true, true);
  });
};

/**
 * @param { import("knex").Knex } knex
 * @returns { Promise<void> }
 */
exports.down = function (knex) {
  return knex.schema.dropTableIfExists("category");
};
