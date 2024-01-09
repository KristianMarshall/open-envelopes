const mysql = require("mysql2");
const { DateTime } = require("luxon");
const fs = require("fs");
const path = require("path");

const connectionInfo = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  port: process.env.MYSQL_PORT,
  database: process.env.MYSQL_DATABASE,
  multipleStatements: true,
  decimalNumbers: true,
  typeCast: function (field, next) {
    if (field.type === "DATE") {
      return DateTime.fromSQL(field.string(), { zone: "utc" }).toISODate();
    }
    return next();
  },
};

const pool = mysql.createPool(connectionInfo);

const autoCatTransferSQL = fs
  .readFileSync(path.join(__dirname, "AutoCatTrans.sql"))
  .toString();

/**
 * Executes a SQL query on the MySQL database.
 *
 * @async
 * @function querySql
 * @param {string} sql - The SQL query to execute.
 * @param {Array} values - An array of values to replace placeholders in the SQL query.
 * @returns {Promise<Object>} A Promise that resolves to the result of the query.
 */
function querySql(sql, values) {
  let safeQuery = mysql.format(sql, values);
  return new Promise((resolve, reject) => {
    pool.query(safeQuery, (error, sqlResult) => {
      if (error) {
        console.error(error);
        return reject(error);
      }

      return resolve(sqlResult);
    });
  });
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
async function tableInsert(table, data) {
  const columns = Object.keys(data);
  const placeholders = columns.map(() => "?").join(", ");
  const values = Object.values(data);

  const sql = `INSERT INTO ${table} 
                (${mysql.escapeId(columns)})
                VALUES (${placeholders})`;

  const result = await querySql(sql, values);
  console.log(result);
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
 */
async function tableUpdate(table, data, idColumnName) {
  const id = data[idColumnName];
  delete data[idColumnName];
  const columns = Object.keys(data);
  const values = Object.values(data);

  const setClause = columns
    .map((column) => `${mysql.escapeId(column)} = ?`)
    .join(", ");

  const sql = `UPDATE ${table} SET ${setClause} 
              WHERE ${mysql.escapeId(idColumnName)} = ?`;

  const result = await querySql(sql, [...values, id]);
  console.log(result);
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
 * @returns {Object} The result of the query.
 */
async function tableDelete(table, idColumnName, id) {
  const sql = `DELETE FROM ${table} WHERE ${mysql.escapeId(idColumnName)} = ?`;
  const result = await querySql(sql, [id]);
  console.log(result);
  return result;
}

module.exports = {
  querySql,
  tableInsert,
  tableUpdate,
  tableDelete,
  pool,
  autoCatTransferSQL,
};
