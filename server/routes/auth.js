"use strict";

const crypto = require("node:crypto");
const express = require("express");
const bcrypt = require("bcryptjs");
const { rateLimit } = require("express-rate-limit");
const { pool, withTransaction } = require("../db");
const { ValidationError } = require("../validation");
const { requireAuthentication } = require("../middleware");

const router = express.Router();
const dummyPasswordHash = bcrypt.hashSync("invalid-login-timing-protection", 12);
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "Trop de tentatives. Réessayez dans quelques minutes." })
});
const inviteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "Trop de tentatives. Réessayez dans quelques minutes." })
});

function validatePassword(password) {
  if (typeof password !== "string" || password.length < 12 || password.length > 128) {
    throw new ValidationError("Le mot de passe doit contenir entre 12 et 128 caractères.");
  }
  return password;
}

router.post("/login", loginLimiter, async (req, res) => {
  const body = req.body || {};
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length > 128) {
    res.status(401).json({ error: "Adresse e-mail ou mot de passe incorrect." });
    return;
  }

  const [rows] = await pool.execute(
    "SELECT id, email, password_hash, role, is_active FROM users WHERE email = ? LIMIT 1",
    [email]
  );
  const user = rows[0];
  const passwordMatches = await bcrypt.compare(password, user && user.password_hash ? user.password_hash : dummyPasswordHash);
  if (!user || !user.is_active || !user.password_hash || !passwordMatches) {
    res.status(401).json({ error: "Adresse e-mail ou mot de passe incorrect." });
    return;
  }

  await new Promise((resolve, reject) => {
    req.session.regenerate((error) => error ? reject(error) : resolve());
  });
  req.session.user = { id: user.id, email: user.email, role: user.role };
  await new Promise((resolve, reject) => {
    req.session.save((error) => error ? reject(error) : resolve());
  });
  res.json({ user: req.session.user });
});

router.get("/me", requireAuthentication, (req, res) => {
  res.json({ user: req.session.user });
});

router.post("/logout", (req, res, next) => {
  if (!req.session) {
    res.clearCookie("dahira.sid");
    res.status(204).end();
    return;
  }
  req.session.destroy((error) => {
    if (error) {
      next(error);
      return;
    }
    res.clearCookie("dahira.sid", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
    res.status(204).end();
  });
});

router.post("/accept-invite", inviteLimiter, async (req, res) => {
  const body = req.body || {};
  const token = typeof body.token === "string" ? body.token.trim() : "";
  const password = validatePassword(body.password);
  if (!/^[a-f0-9]{64}$/i.test(token)) {
    throw new ValidationError("Le lien d’invitation est invalide ou expiré.");
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  await withTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT id, user_id FROM invite_tokens
       WHERE token_hash = ? AND used_at IS NULL AND expires_at > UTC_TIMESTAMP()
       FOR UPDATE`,
      [tokenHash]
    );
    if (!rows.length) throw new ValidationError("Le lien d’invitation est invalide ou expiré.");
    const [updateResult] = await connection.execute(
      "UPDATE users SET password_hash = ? WHERE id = ? AND role = 'member' AND is_active = TRUE",
      [passwordHash, rows[0].user_id]
    );
    if (!updateResult.affectedRows) throw new ValidationError("Le compte associé à cette invitation n’est plus actif.");
    await connection.execute("UPDATE invite_tokens SET used_at = UTC_TIMESTAMP() WHERE id = ?", [rows[0].id]);
    await connection.execute(
      "DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.user.id')) = ?",
      [String(rows[0].user_id)]
    );
  });
  res.status(204).end();
});

module.exports = { router };
