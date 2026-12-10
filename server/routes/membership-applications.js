"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { pool } = require("../db");
const { validateMembershipApplication } = require("../validation");

const router = express.Router();
const applicationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "Trop de demandes envoyées. Réessayez dans quelques minutes." })
});

router.post("/", applicationLimiter, async (req, res) => {
  const application = validateMembershipApplication(req.body || {});
  const [result] = await pool.execute(
    `INSERT INTO membership_applications
      (first_name, last_name, phone, email, address, motivation)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      application.firstName,
      application.lastName,
      application.phone,
      application.email,
      application.address,
      application.motivation
    ]
  );
  if (!req.is("application/json")) {
    res.redirect(303, "/adhesion.html?envoyee=1");
    return;
  }
  res.status(201).json({
    id: result.insertId,
    message: "Votre demande a bien été transmise au bureau pour examen."
  });
});

module.exports = { router };
