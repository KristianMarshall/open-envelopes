const mysql = require("mysql2");

const connectionInfo = {
  host: process.env.MYSQL_HOST,
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  port: process.env.MYSQL_PORT,
  database: process.env.MYSQL_DATABASE,
  multipleStatements: true,
  decimalNumbers: true,
};

const pool = mysql.createPool(connectionInfo);

function querySql(sql, values) {
  let safeQuery = mysql.format(sql, values);
  return new Promise((resolve, reject) => {
    pool.query(safeQuery, (error, sqlResult) => {
      if (error) {
        console.error(error); //WAS: return reject(error);
        return resolve(error);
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

  const result = await querySql(mysql.format(sql, values));
  console.log(result);
  return result.insertId;
}

module.exports = {
  querySql,
  tableInsert,
  pool,
};
