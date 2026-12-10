"use strict";

const express = require("express");
const { pool } = require("../db");

const router = express.Router();

router.get("/", async (req, res) => {
  const [commissions] = await pool.execute(
    "SELECT id, name, description FROM commissions ORDER BY name"
  );
  res.json({ commissions });
});

module.exports = { router };
