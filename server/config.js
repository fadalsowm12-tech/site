"use strict";

require("dotenv").config();

const config = {
  appOrigin: process.env.APP_ORIGIN || "",
  database: {
    host: process.env.DB_HOST || "127.0.0.1",
    port: Number(process.env.DB_PORT || 3306),
    name: (process.env.DB_NAME || "").trim(),
    user: (process.env.DB_USER || "").trim(),
    password: process.env.DB_PASSWORD || ""
  },
  nodeEnv: process.env.NODE_ENV || "development",
  port: Number(process.env.PORT || 3000),
  sessionSecret: process.env.SESSION_SECRET || "",
  trustProxy: process.env.TRUST_PROXY === "true"
};

function validateDatabaseConfig(database, nodeEnv) {
  const name = typeof database.name === "string" ? database.name.trim() : "";
  const user = typeof database.user === "string" ? database.user.trim() : "";
  const password = typeof database.password === "string" ? database.password : "";
  if (!name) {
    throw new Error("DB_NAME est obligatoire. Configurez le nom de la base dans votre fichier .env.");
  }
  if (!user) {
    throw new Error("DB_USER est obligatoire. Configurez un utilisateur MySQL dédié dans votre fichier .env.");
  }
  if (!password.trim()) {
    throw new Error("DB_PASSWORD est obligatoire. Configurez un mot de passe MySQL dans votre fichier .env.");
  }
  if (nodeEnv === "production" && user.toLowerCase() === "root") {
    throw new Error("DB_USER ne peut pas être root en production. Utilisez un compte MySQL dédié.");
  }
}

function validateConfig() {
  if (!Number.isInteger(config.port) || config.port < 1 || config.port > 65535) {
    throw new Error("PORT doit être un port TCP valide.");
  }

  if (!Number.isInteger(config.database.port) || config.database.port < 1 || config.database.port > 65535) {
    throw new Error("DB_PORT doit être un port TCP valide.");
  }

  validateDatabaseConfig(config.database, config.nodeEnv);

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

module.exports = { config, validateConfig, validateDatabaseConfig };
