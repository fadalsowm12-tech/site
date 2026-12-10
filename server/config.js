"use strict";

require("dotenv").config();

const config = {
  appOrigin: process.env.APP_ORIGIN || "",
  database: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    name: process.env.DB_NAME || "dahira_massalikoul_jinane",
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || ""
  },
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3000),
  sessionSecret: process.env.SESSION_SECRET || "",
  trustProxy: process.env.TRUST_PROXY === "true"
};

function validateConfig() {
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("PORT doit être un port TCP valide.");
  }

  if (!Number.isInteger(config.database.port) || config.database.port < 1 || config.database.port > 65535) {
    throw new Error("DB_PORT doit être un port TCP valide.");
  }

  if (config.sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET doit contenir au moins 32 caractères. Configurez-le dans votre fichier .env.");
  }

  if (config.appOrigin) {
    let parsedOrigin;
    try {
      parsedOrigin = new URL(config.appOrigin);
    } catch (error) {
      throw new Error("APP_ORIGIN doit être une URL complète, par exemple http://localhost:3000.");
    }

    if (parsedOrigin.origin !== config.appOrigin) {
      throw new Error("APP_ORIGIN ne doit contenir ni chemin ni barre oblique finale.");
    }
  }
}

module.exports = { config, validateConfig };
