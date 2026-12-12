"use strict";

const express = require("express");
const { pool } = require("../db");
const { requireRole } = require("../middleware");

const router = express.Router();
router.use(requireRole("member"));

router.get("/summary", async (req, res) => {
  const [members] = await pool.execute(
    `SELECT m.id, m.first_name AS firstName, m.last_name AS lastName,
            m.phone, m.status, m.joined_at AS joinedAt,
            c.name AS commissionName
     FROM members m
     LEFT JOIN commissions c ON c.id = m.commission_id
     WHERE m.user_id = ? LIMIT 1`,
    [req.session.user.id]
  );
  if (!members.length) {
    res.status(404).json({ error: "Profil membre introuvable. Contactez un administrateur." });
    return;
  }

  const [dues] = await pool.execute(
    `SELECT d.id, d.period, d.amount_xof AS amountXof, d.due_date AS dueDate,
            COALESCE(SUM(p.amount_xof), 0) AS paidXof
     FROM dues d
     LEFT JOIN payments p ON p.due_id = d.id
     WHERE d.member_id = ?
     GROUP BY d.id, d.period, d.amount_xof, d.due_date
     ORDER BY d.period DESC`,
    [members[0].id]
  );
  res.json({
    member: members[0],
    dues: dues.map((due) => ({
      ...due,
      amountXof: Number(due.amountXof),
      paidXof: Number(due.paidXof),
      status: Number(due.paidXof) >= Number(due.amountXof)
        ? "paid"
        : Number(due.paidXof) > 0 ? "partial" : "unpaid"
    }))
  });
});

router.get("/commissions", async (req, res) => {
  const [commissions] = await pool.execute(
    `SELECT c.id, c.name, c.description,
            c.name_en AS nameEn, c.name_wo AS nameWo,
            c.description_en AS descriptionEn, c.description_wo AS descriptionWo
     FROM members m
     JOIN commissions c ON c.id = m.commission_id
     WHERE m.user_id = ? AND m.status = 'active'
     ORDER BY c.name`,
    [req.session.user.id]
  );
  res.json({ commissions });
});

module.exports = { router };
