const mysql = require("mysql2/promise");
const { DateTime } = require("luxon");
const fs = require("fs");
const path = require("path");
const { sendEvent } = require("../Routes/Events.route");
const { tablePrimaryKeys } = require("./constants");
const ApiError = require("../utils/ApiError");

const schemaVersion = 48;

const autoCatTransferSQL = fs
  .readFileSync(path.join(__dirname, "AutoCatTrans.sql"))
  .toString();

const setupDatabaseSQL = fs
  .readFileSync(path.join(__dirname, "setupDatabase.sql"))
  .toString();

const startingRowsSQL = fs
  .readFileSync(path.join(__dirname, "startingRows.sql"))
  .toString();

const createViewsSQL = fs
  .readFileSync(path.join(__dirname, "createViews.sql"))
  .toString();

const createProcsSQL = fs
  .readFileSync(path.join(__dirname, "createProcs.sql"))
  .toString()
  .replace(/\r\n/g, "\n");

const connectionInfo = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  port: process.env.MYSQL_PORT,
  database: process.env.MYSQL_DATABASE,
  decimalNumbers: true,
  typeCast: function (field, next) {
    if (field.type === "DATE") {
      return DateTime.fromSQL(field.string(), { zone: "utc" }).toISODate();
    }
    return next();
  },
};

let pool;
let shutdownHandlersRegistered = false;

const connectDatabase = async () => {
  let schemaCreated = false;
  let dbSchemaVersion = schemaVersion;

  if (pool && !pool._closed) {
    try {
      const connection = await pool.getConnection();
      connection.release();
      return; // If already connected, return
    } catch (_err) {
      await closeDatabase(); // Reconnect below with a fresh pool
    }
  }

  // Retry until MySQL is reachable, creating the database if it doesn't exist.
  // Each failed pool is discarded so the next attempt connects to the new
  // database and falls through to the setup/migration checks below.
  for (;;) {
    try {
      pool = mysql.createPool(connectionInfo);
      const connection = await pool.getConnection();
      console.log("Connected to MySQL");
      connection.release(); // Release the connection back to the pool
      break;
    } catch (err) {
      await pool.end().catch(() => {});

      if (err.code === "ER_BAD_DB_ERROR") {
        await createSchema();
        schemaCreated = true;
      }

      console.log("Waiting for MySQL to initialize or reconnecting...");
      await new Promise((resolve) => setTimeout(resolve, 5000)); // Try to connect again after 5 seconds
    }
  }

  // Listen for SIGINT (Ctrl+C) and SIGTERM (docker stop) once, even if this
  // runs again on reconnect
  if (!shutdownHandlersRegistered) {
    process.once("SIGINT", shutdown).once("SIGTERM", shutdown);
    shutdownHandlersRegistered = true;
  }

  try {
    // Not querySql: on a new database the missing table is expected, and its
    // error log would look like a failure on the first start
    const [dbSchemaVersionTable] = await pool.query(
      `SELECT * from schemaVersion ORDER BY version DESC`
    );

    if (dbSchemaVersionTable?.length > 0)
      dbSchemaVersion = dbSchemaVersionTable[0].version;
  } catch (error) {
    if (error.code === "ER_NO_SUCH_TABLE") {
      await setupDatabase(schemaCreated);
    } else throw error;
  }

  // If the schema version is less than the current version, run migrations
  if (dbSchemaVersion < schemaVersion) {
    await runMigrations();
  }
};

async function closeDatabase() {
  if (pool) {
    try {
      await pool.end();
      console.log("Disconnected from MySQL");
    } catch (err) {
      console.error(err);
    }
  }
}

async function shutdown() {
  await closeDatabase();
  process.exit(0);
}

async function createSchema() {
  console.log("Creating schema...");
  const connection = await mysql.createConnection({
    ...connectionInfo,
    database: null,
  });

  const sql = `CREATE DATABASE ${mysql.escapeId(process.env.MYSQL_DATABASE)};`;
  try {
    await connection.query(sql);
    console.log("Schema created successfully");
  } catch (err) {
    console.error(err);
  } finally {
    await connection.end();
  }
}

async function setupDatabase(schemaCreated) {
  console.log("Setting up database...");

  try {
    await runSqlScript(setupDatabaseSQL);
    await runSqlScript(startingRowsSQL);
    await runSqlScript(createViewsSQL);
    await runSqlScript(createProcsSQL);

    // Update the schema version
    await updateSchemaVersion(schemaVersion);

    // Update the migrations table with the latest migration
    let migrationFiles = fs
      .readdirSync(path.join(__dirname, "migrations"))
      .sort();
    if (migrationFiles.length > 0)
      await updateMigrationTable(migrationFiles[migrationFiles.length - 1]);
  } catch (error) {
    // If an error occurs, drop the database if it was created in this run
    if (schemaCreated)
      await querySql(
        `DROP DATABASE ${mysql.escapeId(process.env.MYSQL_DATABASE)}`
      );
    throw error;
  }

  console.log("Database setup complete");
}

async function runMigrations() {
  console.log("Running migrations...");

  const migrationsTable = await querySql(
    `SELECT * from migrations ORDER BY migrationID DESC`
  );

  //get a list of migration files and sort them
  let migrationFiles = fs
    .readdirSync(path.join(__dirname, "migrations"))
    .sort();

  //filter out migrations that have already been run
  if (migrationsTable.length > 0)
    migrationFiles = migrationFiles.filter(
      (file) =>
        file.endsWith(".sql") &&
        parseInt(migrationsTable[0].migrationName.split("-")[0]) <
          parseInt(file.split("-")[0])
    );

  //run each of the new migrations
  for (const file of migrationFiles) {
    const migrationSQL = fs
      .readFileSync(path.join(__dirname, "migrations", file))
      .toString();
    console.log("Running migration", file);

    await runSqlScript(migrationSQL);

    //update the migrations table
    await updateMigrationTable(file);
  }

  //update the views and procs
  await runSqlScript(createViewsSQL);
  await runSqlScript(createProcsSQL);

  //Update the schema version
  await updateSchemaVersion(schemaVersion);

  console.log("Migrations complete");
}

async function updateSchemaVersion(schemaVersion) {
  await querySql(`INSERT INTO schemaVersion (version) VALUES (?)`, [
    schemaVersion,
  ]);
}

async function updateMigrationTable(migrationName) {
  await querySql(`INSERT INTO migrations (migrationName) VALUES (?)`, [
    migrationName,
  ]);
}

// The setup, migration, view and procedure files hold many statements each.
// They run on a pool of their own, the only one with multipleStatements: on
// the shared pool an injection could then only ever be one statement.
async function runSqlScript(sql) {
  const scriptPool = mysql.createPool({
    ...connectionInfo,
    multipleStatements: true,
    connectionLimit: 1,
  });
  try {
    await querySql(sql, undefined, scriptPool);
  } finally {
    await scriptPool.end();
  }
}

/**
 * Wraps a set of database operations in a transaction.
 *
 * @param {Function} callback - The callback function to execute within the transaction.
 * The callback should be an async function that takes a connection as an argument.
 * If the callback throws an error, the transaction is rolled back.
 * If the callback completes successfully, the transaction is committed.
 *
 * Events of tableInsert, tableUpdate and tableDelete calls that were given the
 * connection are sent after the commit, and dropped on a rollback.
 *
 * @returns {Promise} A promise that resolves when the transaction has been committed,
 * or rejects when the transaction has been rolled back.
 *
 * @throws {Error} If an error occurs during the transaction.
 *
 * @example
 *
 * await transactionWrapper(async (connection) => {
 *   const [rows1] = await connection.execute('UPDATE table1 SET field1 = ? WHERE field2 = ?', ['value1', 'value2']);
 *   const [rows2] = await connection.execute('UPDATE table2 SET field1 = ? WHERE field2 = ?', ['value3', 'value4']);
 * });
 */
async function transactionWrapper(callback) {
  const connection = await pool.getConnection();
  await connection.beginTransaction();
  // Events of the table helpers wait here until the commit (see emitEvent)
  connection.pendingEvents = [];

  try {
    await callback(connection);
    await connection.commit();
    const events = connection.pendingEvents;
    connection.pendingEvents = undefined;
    for (const [event, triggeringSessionID] of events)
      sendEvent(event, triggeringSessionID);
  } catch (error) {
    connection.pendingEvents = undefined; // a rolled back change sends nothing
    await connection.rollback();
    console.error("Transaction has been rolled back.", error);
    throw error;
  } finally {
    connection.release();
  }
}

// Sends an event now, or after the commit when it belongs to a transaction
function emitEvent(connection, event, triggeringSessionID) {
  if (connection?.pendingEvents)
    connection.pendingEvents.push([event, triggeringSessionID]);
  else sendEvent(event, triggeringSessionID);
}

function getPoolConnection() {
  return pool.getConnection();
}

/**
 * Executes a SQL query on the MySQL database.
 *
 * @async
 * @param {string} sql - The SQL query to execute.
 * @param {Array} values - An array of values to replace placeholders in the SQL query.
 * @param {Object} [connection=pool] - An optional connection or pool to use. If not provided, the default pool is used.
 * @returns {Promise<Object>} A Promise that resolves to the result of the query.
 */
async function querySql(sql, values, connection = pool) {
  let safeQuery = mysql.format(sql, values);
  try {
    // A lost connection is thrown like any other error: the pool opens new
    // connections on demand, so it recovers by itself when MySQL is back
    const [sqlResult] = await connection.query(safeQuery);
    return sqlResult;
  } catch (error) {
    console.error("SQL Error: ", error);
    throw error;
  }
}

/**
 * Inserts data into a specified table in the database.
 *
 * @async
 * @function tableInsert
 * @param {string} table - The name of the table to insert data into.
 * @param {Object} data - The data to insert into the table with keys corresponding to column names.
 * @returns {Promise<number>} The ID of the inserted row.
 */
async function tableInsert(table, data, triggeringSessionID, connection) {
  const columns = Object.keys(data);
  const placeholders = columns.map(() => "?").join(", ");
  const values = Object.values(data);

  const sql = `INSERT INTO ${table} 
                (${mysql.escapeId(columns)})
                VALUES (${placeholders})`;

  const result = await querySql(sql, values, connection);
  emitEvent(
    connection,
    {
      type: "insert",
      table,
      data: {
        ...data,
        // 0 for a table whose key isn't an auto-increment (loan)
        [tablePrimaryKeys[table]]:
          result.insertId || data[tablePrimaryKeys[table]],
        newRow: false,
      },
    },
    triggeringSessionID
  );
  return result;
}

/**
 * Updates data in a specified table in the database.
 *
 * @async
 * @function tableUpdate
 * @param {string} table - The name of the table to update data in.
 * @param {Object} data - The data to update in the table with keys corresponding to column names.
 * @param {string} idColumnName - The name of the ID column in the table.
 * @returns {Object} The result of the query.
 * @throws {ApiError} 400 when there is nothing to set, or no row has the ID
 */
async function tableUpdate(
  table,
  data,
  idColumnName,
  triggeringSessionID,
  connection
) {
  const id = data[idColumnName];
  delete data[idColumnName];
  const columns = Object.keys(data);
  const values = Object.values(data);
  if (columns.length === 0) throw new ApiError(400, "Nothing to update.");

  const setClause = columns
    .map((column) => `${mysql.escapeId(column)} = ?`)
    .join(", ");

  const sql = `UPDATE ${table} SET ${setClause} 
              WHERE ${mysql.escapeId(idColumnName)} = ?`;

  const result = await querySql(sql, [...values, id], connection);
  // mysql2 counts matched rows (not only changed ones), so 0 means no such row
  if (result.affectedRows === 0)
    throw new ApiError(400, "This row no longer exists.");
  emitEvent(
    connection,
    { type: "update", table, data: { ...data, [idColumnName]: id } },
    triggeringSessionID
  );
  return result;
}

/**
 * Deletes a row from the specified table in the database.
 *
 * @async
 * @function tableDelete
 * @param {string} table - The name of the table to delete a row from.
 * @param {string} idColumnName - The name of the ID column in the table.
 * @param {number} id - The ID of the row to delete.
 * @param {Object} [connection] - A connection of a transactionWrapper to run in (its event is sent after the commit).
 * @returns {Object} The result of the query.
 */
async function tableDelete(
  table,
  idColumnName,
  id,
  triggeringSessionID,
  connection
) {
  const sql = `DELETE FROM ${table} WHERE ${mysql.escapeId(idColumnName)} = ?`;
  const result = await querySql(sql, [id], connection);
  emitEvent(
    connection,
    {
      type: "delete",
      table,
      data: { [idColumnName]: id, _action: "delete" },
    },
    triggeringSessionID
  );
  return result;
}

/**
 * Deletes several rows of a table in one database transaction: all or
 * nothing. Each row gets its delete event, sent after the commit. If one of
 * the IDs doesn't exist nothing is deleted.
 *
 * @function tableDeleteMany
 * @param {string} table - The name of the table to delete rows from.
 * @param {string} idColumnName - The name of the ID column in the table.
 * @param {number[]} ids - Validated IDs (see parseIdList in utils/common.js).
 * @param {string} triggeringSessionID
 * @param {string} notFoundMessage - The 400 message when an ID doesn't exist.
 * @param {Object} [connection] - A connection of a transactionWrapper to run in, else it gets its own transaction.
 * @returns {Promise<{affectedRows: number}>}
 * @throws {ApiError} 400 when one of the rows doesn't exist
 */
async function tableDeleteMany(
  table,
  idColumnName,
  ids,
  triggeringSessionID,
  notFoundMessage,
  connection
) {
  let affectedRows = 0;
  const deleteAll = async (connection) => {
    for (const id of ids) {
      const result = await tableDelete(
        table,
        idColumnName,
        id,
        triggeringSessionID,
        connection
      );
      if (result.affectedRows === 0) throw new ApiError(400, notFoundMessage);
      affectedRows += result.affectedRows;
    }
  };
  await (connection ? deleteAll(connection) : transactionWrapper(deleteAll));
  return { affectedRows };
}

module.exports = {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  tableDeleteMany,
  getPoolConnection,
  autoCatTransferSQL,
  connectDatabase,
  transactionWrapper,
  connectionInfo,
};
