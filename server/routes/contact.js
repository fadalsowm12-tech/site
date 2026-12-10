"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { pool } = require("../db");
const { validateContact } = require("../validation");

const router = express.Router();
const contactLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "Trop de messages envoyés. Réessayez dans quelques minutes." })
});

router.post("/", contactLimiter, async (req, res) => {
  const contact = validateContact(req.body || {});
  await pool.execute(
    `INSERT INTO contact_messages (name, email, phone, subject, message)
     VALUES (?, ?, ?, ?, ?)`,
    [contact.name, contact.email, contact.phone, contact.subject, contact.message]
  );

  if (req.is("application/json")) {
    res.status(201).json({ message: "Votre message a bien été transmis à la dahira." });
    return;
  }
  res.redirect(303, "/message-envoye.html");
});

module.exports = { router };
