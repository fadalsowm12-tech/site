"use strict";

const { createApp } = require("./app");
const { pool } = require("./db");
const { config, validateConfig } = require("./config");

async function start() {
  validateConfig();
  try {
    await pool.query("SELECT 1 FROM sessions LIMIT 0");
    await pool.query("SELECT 1 FROM users LIMIT 0");
    await pool.execute("DELETE FROM sessions WHERE expires <= ?", [Date.now()]);
  } catch (error) {
    throw new Error(`MySQL n’est pas prêt (${error.message}). Vérifiez .env puis exécutez npm run db:migrate.`);
  }

  const sessionCleanup = setInterval(() => {
    pool.execute("DELETE FROM sessions WHERE expires <= ?", [Date.now()])
      .catch((error) => console.error("Échec du nettoyage des sessions expirées:", error.message));
  }, 60 * 60 * 1000);
  sessionCleanup.unref();

  const server = createApp().listen(config.port, () => {
    console.log(`Site et API disponibles sur http://localhost:${config.port}`);
  });

  function shutdown() {
    server.close(async () => {
      clearInterval(sessionCleanup);
      await pool.end();
      process.exit(0);
    });
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start().catch(async (error) => {
  console.error("Impossible de démarrer la plateforme:", error.message);
  await pool.end();
  process.exitCode = 1;
});
