"use strict";

const express = require("express");
const { pool } = require("../db");

const router = express.Router();

router.get("/", async (req, res) => {
  const [commissions] = await pool.execute(
    `SELECT id, name, description, name_en AS nameEn, name_wo AS nameWo,
            description_en AS descriptionEn, description_wo AS descriptionWo
     FROM commissions ORDER BY name`
  );
  res.json({ commissions });
});

module.exports = { router };
