// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 12/11/2026
// │ Database connection
// └──────────────────────────────────────────────────────────────────────────┘

const mysql = require('mysql2/promise');
const timezone = require('../utils/timezone');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// Each connection talks to MySQL in the bridge's own timezone, so CURRENT_TIMESTAMP, NOW()
// and the dates mysql2 reads back mean the same moment in Node and in the database.
pool.pool.on('connection', (connection) => {
  connection.query(`SET time_zone = '${timezone.offset()}'`);
});

// Test connection
pool.getConnection()
  .then(connection => {
    console.log('Database connected successfully');
    connection.release();
  })
  .catch(err => {
    console.error('Database connection failed:', err.message);
  });

module.exports = pool;
