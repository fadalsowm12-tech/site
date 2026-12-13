"use strict";

const express = require("express");
const { rateLimit } = require("express-rate-limit");
const { pool } = require("../db");
const { requireRole } = require("../middleware");
const { MAX_MEMBER_IMAGE_BYTES, normalizeMemberImage } = require("../member-image");

const router = express.Router();
const memberImageTables = {
  photo: "member_profile_photos",
  cover: "member_profile_covers"
};
router.use(requireRole("member"));
const photoUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  handler: (req, res) => res.status(429).json({ error: "Trop de changements de photo. Réessayez dans quelques minutes." })
});

router.get("/summary", async (req, res) => {
  const [members] = await pool.execute(
    `SELECT m.id, m.id AS memberId, m.first_name AS firstName, m.last_name AS lastName,
            m.phone, m.status, m.joined_at AS joinedAt,
            c.name AS commissionName,
            EXISTS(SELECT 1 FROM member_profile_photos WHERE member_id = m.id) AS hasPhoto,
            EXISTS(SELECT 1 FROM member_profile_covers WHERE member_id = m.id) AS hasCover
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

router.get("/directory", async (req, res) => {
  const [members] = await pool.execute(
    `SELECT m.id, m.first_name AS firstName, m.last_name AS lastName,
            EXISTS(SELECT 1 FROM member_profile_photos WHERE member_id = m.id) AS hasPhoto,
            EXISTS(SELECT 1 FROM member_profile_covers WHERE member_id = m.id) AS hasCover
     FROM members m
     WHERE m.status = 'active'
     ORDER BY m.last_name, m.first_name`
  );
  res.json({ members });
});

async function sendMemberImage(req, res, imageKind) {
  const imageTable = memberImageTables[imageKind];
  const memberId = Number(req.params.id);
  if (!Number.isSafeInteger(memberId) || memberId < 1) {
    res.status(400).json({ error: "Le membre est invalide." });
    return;
  }
  const [images] = await pool.execute(
    `SELECT member_images.media_type AS mediaType, member_images.image_data AS imageData
     FROM ${imageTable} member_images
     JOIN members ON members.id = member_images.member_id
     WHERE member_images.member_id = ? AND members.status = 'active'
     LIMIT 1`,
    [memberId]
  );
  if (!images.length) {
    res.status(404).json({ error: "Image de profil introuvable." });
    return;
  }
  res.set({
    "Content-Type": images[0].mediaType,
    "Content-Length": images[0].imageData.length,
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox"
  });
  res.send(images[0].imageData);
}

async function saveMemberImage(req, res, imageKind) {
  const imageTable = memberImageTables[imageKind];
  const { mediaType, imageData } = await normalizeMemberImage(req.body);

  const [members] = await pool.execute(
    "SELECT id FROM members WHERE user_id = ? AND status = 'active' LIMIT 1",
    [req.session.user.id]
  );
  if (!members.length) {
    res.status(404).json({ error: "Profil membre introuvable. Contactez un administrateur." });
    return;
  }
  await pool.execute(
    `INSERT INTO ${imageTable} (member_id, media_type, image_data)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE media_type = VALUES(media_type), image_data = VALUES(image_data)`,
    [members[0].id, mediaType, imageData]
  );
  res.status(204).end();
}

async function removeMemberImage(req, res, imageKind) {
  const imageTable = memberImageTables[imageKind];
  const [members] = await pool.execute(
    "SELECT id FROM members WHERE user_id = ? LIMIT 1",
    [req.session.user.id]
  );
  if (!members.length) {
    res.status(404).json({ error: "Profil membre introuvable. Contactez un administrateur." });
    return;
  }
  await pool.execute(`DELETE FROM ${imageTable} WHERE member_id = ?`, [members[0].id]);
  res.status(204).end();
}

for (const imageKind of Object.keys(memberImageTables)) {
  router.get(`/members/:id/${imageKind}`, (req, res) => sendMemberImage(req, res, imageKind));
  router.post(
    `/profile/${imageKind}`,
    photoUploadLimiter,
    express.raw({ type: "application/octet-stream", limit: MAX_MEMBER_IMAGE_BYTES }),
    (req, res) => saveMemberImage(req, res, imageKind)
  );
  router.delete(`/profile/${imageKind}`, (req, res) => removeMemberImage(req, res, imageKind));
}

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
