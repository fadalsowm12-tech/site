"use strict";

const { config } = require("./config");
const { pool } = require("./db");
const { roleHasAccess } = require("./admin-roles");

function sameOrigin(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    next();
    return;
  }

  const origin = req.get("origin");
  if (!origin) {
    res.status(403).json({ error: "Origine de la requête manquante." });
    return;
  }

  try {
    const expectedOrigin = config.appOrigin || `${req.protocol}://${req.get("host")}`;
    if (new URL(origin).origin !== expectedOrigin) {
      res.status(403).json({ error: "Origine de la requête non autorisée." });
      return;
    }
  } catch (error) {
    res.status(403).json({ error: "Origine de la requête invalide." });
    return;
  }

  next();
}

async function loadActiveSessionUser(req, res) {
  if (!req.session || !req.session.user) {
    res.status(401).json({ error: "Veuillez vous connecter." });
    return null;
  }
  const [rows] = await pool.execute(
    "SELECT id, email, role, is_active FROM users WHERE id = ? LIMIT 1",
    [req.session.user.id]
  );
  const user = rows[0];
  if (!user || !user.is_active) {
    await new Promise((resolve, reject) => {
      req.session.destroy((error) => error ? reject(error) : resolve());
    });
    res.clearCookie("dahira.sid", { httpOnly: true, sameSite: "lax", secure: config.nodeEnv === "production" });
    res.status(401).json({ error: "Votre compte n’est plus actif. Veuillez vous reconnecter." });
    return null;
  }
  req.session.user = { id: user.id, email: user.email, role: user.role };
  return user;
}

async function requireAuthentication(req, res, next) {
  const user = await loadActiveSessionUser(req, res);
  if (user) next();
}

function requireRole(role) {
  return async (req, res, next) => {
    const user = await loadActiveSessionUser(req, res);
    if (!user) return;
    if (!roleHasAccess(user.role, role)) {
      res.status(403).json({ error: "Vous n’avez pas l’autorisation d’effectuer cette action." });
      return;
    }
    next();
  };
}

module.exports = { requireAuthentication, requireRole, sameOrigin };
