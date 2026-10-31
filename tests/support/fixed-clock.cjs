// Test-only preload for the backend (`node -r`): pins "now" to TEST_NOW so
// reports that default to the current month are deterministic.
//
// Only Luxon and MySQL's NOW()/CURDATE() are pinned. The global Date is left
// alone so session cookie expiry stays on real time; otherwise the browser
// would discard the login cookie as already expired.
const fixedMillis = Date.parse(process.env.TEST_NOW);
if (Number.isNaN(fixedMillis)) {
  throw new Error(`fixed-clock: TEST_NOW is not a valid date: ${process.env.TEST_NOW}`);
}

const requireFromBackend = (id) =>
  require(require.resolve(id, { paths: [process.cwd()] }));

requireFromBackend("luxon").Settings.now = () => fixedMillis;

// SET TIMESTAMP is per connection, so apply it to every pooled connection.
const mysql = requireFromBackend("mysql2/promise");
const createPool = mysql.createPool;
mysql.createPool = (...args) => {
  const pool = createPool(...args);
  pool.pool.on("connection", (connection) => {
    connection.query(`SET TIMESTAMP = ${fixedMillis / 1000}`);
  });
  return pool;
};

console.warn(`fixed-clock: backend time pinned to ${process.env.TEST_NOW}`);
