"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const mysql = require("mysql2/promise");
const { config, validateDatabaseConfig } = require("../server/config");

async function main() {
  validateDatabaseConfig(config.database, config.nodeEnv);
  if (!/^[a-zA-Z0-9_]+$/.test(config.database.name)) {
    throw new Error("DB_NAME ne peut contenir que des lettres, chiffres et underscores.");
  }
  const connection = await mysql.createConnection({
    host: config.database.host,
    port: config.database.port,
    database: config.database.name,
    user: config.database.user,
    password: config.database.password,
    multipleStatements: true
  });

  try {
    await connection.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
        filename VARCHAR(190) NOT NULL PRIMARY KEY,
        applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
    );
    const migrationDirectory = path.join(__dirname, "..", "database", "migrations");
    const migrations = (await fs.readdir(migrationDirectory))
      .filter((name) => /^\d+_[a-z0-9_-]+\.sql$/i.test(name))
      .sort();

    for (const filename of migrations) {
      const [applied] = await connection.execute(
        "SELECT filename FROM schema_migrations WHERE filename = ?",
        [filename]
      );
      if (applied.length) continue;

      const sql = await fs.readFile(path.join(migrationDirectory, filename), "utf8");
      await connection.query(sql);
      await connection.execute("INSERT INTO schema_migrations (filename) VALUES (?)", [filename]);
      console.log(`Migration appliquée : ${filename}`);
    }

    console.log("Migrations terminées.");
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Échec de la migration MySQL:", error.message);
  process.exitCode = 1;
});
