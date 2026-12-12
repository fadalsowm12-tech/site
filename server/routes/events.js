"use strict";

const express = require("express");
const { pool } = require("../db");
const { validateEvent, positiveId } = require("../validation");
const { requireRole } = require("../middleware");

const router = express.Router();
const adminOnly = requireRole("admin");

router.get("/", async (req, res) => {
  const includePastEvents = req.query.scope === "all";
  const [rows] = await pool.execute(
    `SELECT id, title, description, title_en AS titleEn, title_wo AS titleWo,
            description_en AS descriptionEn, description_wo AS descriptionWo,
            location, starts_at AS startsAt,
            ends_at AS endsAt, status
     FROM events
     WHERE status = 'published'${includePastEvents ? "" : " AND starts_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)"}
     ORDER BY starts_at ASC`
  );
  res.json({ events: rows });
});

router.get("/manage", adminOnly, async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT id, title, description, title_en AS titleEn, title_wo AS titleWo,
            description_en AS descriptionEn, description_wo AS descriptionWo,
            location, starts_at AS startsAt,
            ends_at AS endsAt, status, created_at AS createdAt
     FROM events ORDER BY starts_at DESC`
  );
  res.json({ events: rows });
});

router.post("/", adminOnly, async (req, res) => {
  const event = validateEvent(req.body || {});
  const [result] = await pool.execute(
    `INSERT INTO events
      (title, description, title_en, title_wo, description_en, description_wo,
       location, starts_at, ends_at, status, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      event.title, event.description, event.titleEn, event.titleWo,
      event.descriptionEn, event.descriptionWo, event.location,
      event.startsAt, event.endsAt, event.status, req.session.user.id
    ]
  );
  res.status(201).json({ id: result.insertId, ...event });
});

router.patch("/:id", adminOnly, async (req, res) => {
  const id = positiveId(req.params.id, "L’événement");
  const event = validateEvent(req.body || {});
  const [existing] = await pool.execute("SELECT id FROM events WHERE id = ? LIMIT 1", [id]);
  if (!existing.length) {
    res.status(404).json({ error: "Événement introuvable." });
    return;
  }
  await pool.execute(
    `UPDATE events
     SET title = ?, description = ?, title_en = ?, title_wo = ?,
         description_en = ?, description_wo = ?, location = ?,
         starts_at = ?, ends_at = ?, status = ?
     WHERE id = ?`,
    [
      event.title, event.description, event.titleEn, event.titleWo,
      event.descriptionEn, event.descriptionWo, event.location,
      event.startsAt, event.endsAt, event.status, id
    ]
  );
  res.json({ id, ...event });
});

router.delete("/:id", adminOnly, async (req, res) => {
  const id = positiveId(req.params.id, "L’événement");
  const [result] = await pool.execute("DELETE FROM events WHERE id = ?", [id]);
  if (!result.affectedRows) {
    res.status(404).json({ error: "Événement introuvable." });
    return;
  }
  res.status(204).end();
});

module.exports = { router };
