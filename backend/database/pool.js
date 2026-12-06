const mysql = require('mysql2/promise');
const { config } = require('../utils/config');

let pool = null;

function createPool(customConfig = {}) {
  const dbConfig = {
    host: customConfig.host || config.DB_HOST,
    port: customConfig.port || config.DB_PORT,
    user: customConfig.user || config.DB_USER,
    password: customConfig.password !== undefined ? customConfig.password : config.DB_PASSWORD,
    database: customConfig.database || config.DB_NAME,
    waitForConnections: true,
    connectionLimit: customConfig.connectionLimit || config.DB_POOL_LIMIT,
    queueLimit: 0,
    timezone: 'Z',
    dateStrings: false,
    multipleStatements: false,
    allowPublicKeyRetrieval: true
  };

  return mysql.createPool(dbConfig);
}

function getPool() {
  if (!pool) {
    pool = createPool();
  }
  return pool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().execute(sql, params);
  return rows;
}

/**
 * Executes a callback inside an ACID MySQL transaction, rolling back on any error.
 */
async function withTransaction(callback) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  createPool,
  getPool,
  query,
  withTransaction,
  closePool
};
