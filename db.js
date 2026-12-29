const { Pool } = require("pg");
require("dotenv").config();

const pool = new Pool(
    process.env.DATABASE_URL
        ? {
              connectionString: process.env.DATABASE_URL,
              ssl: process.env.NODE_ENV === "production"
                  ? { rejectUnauthorized: false }
                  : false,
          }
        : {
              user: process.env.DB_USER,
              host: process.env.DB_HOST,
              database: process.env.DB_NAME,
              password: process.env.DB_PASSWORD,
              port: Number(process.env.DB_PORT),
          }
);

pool.connect()
    .then((client) => {
        console.log("PostgreSQL connected successfully!");
        client.release();
    })
    .catch((err) => {
        console.error("Database connection failed:", err.message);
    });

const closeDatabase = async () => {
    await pool.end();
};

module.exports = pool;
module.exports.closeDatabase = closeDatabase;