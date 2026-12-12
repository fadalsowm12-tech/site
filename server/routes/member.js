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

router.get("/notifications", async (req, res) => {
  const [members] = await pool.execute(
    "SELECT id FROM members WHERE user_id = ? LIMIT 1",
    [req.session.user.id]
  );
  if (!members.length) {
    res.status(404).json({ error: "Profil membre introuvable. Contactez un administrateur." });
    return;
  }

  const [notifications] = await pool.execute(
    `SELECT events.id AS eventId, events.title, events.title_en AS titleEn,
            events.title_wo AS titleWo, events.location,
            events.starts_at AS startsAt,
            CONCAT(host_member.first_name, ' ', host_member.last_name) AS hostName,
            member_notifications.created_at AS createdAt
     FROM member_notifications
     JOIN events ON events.id = member_notifications.event_id
     JOIN event_hosts ON event_hosts.event_id = events.id
     JOIN members AS host_member ON host_member.id = event_hosts.member_id
     WHERE member_notifications.member_id = ?
     ORDER BY member_notifications.created_at DESC
     LIMIT 30`,
    [members[0].id]
  );
  res.json({ notifications });
});

module.exports = { router };
