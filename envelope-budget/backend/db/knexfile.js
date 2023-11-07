// Update with your config settings.
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
/**
 * @type { Object.<string, import("knex").Knex.Config> }
 */
module.exports = {
  development: {
    client: "mysql2",
    connection: {
      host: process.env.MYSQL_HOST,
      port: process.env.MYSQL_PORT,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE,
    },
    debug: true,
    migrations: {
      directory: "./envelope-budget/backend/db/migrations",
    },
    seeds: {
      directory: "./envelope-budget/backend/db/seeds",
    },
  },

  production: {
    client: "mysql2",
    connection: {
      host: process.env.MYSQL_HOST,
      port: process.env.MYSQL_PORT,
      user: process.env.MYSQL_USER,
      password: process.env.MYSQL_PASSWORD,
      database: process.env.MYSQL_DATABASE, //TODO: different prod database
    },
    migrations: {
      directory: "./envelope-budget/backend/db/migrations",
    },
    seeds: {
      directory: "./envelope-budget/backend/db/seeds",
    },
  },
};
