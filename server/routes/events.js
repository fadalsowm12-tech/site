"use strict";

const crypto = require("node:crypto");
const express = require("express");
const { pool, withTransaction } = require("../db");
const { validateEvent, positiveId } = require("../validation");
const { getEligibleHosts, selectNextHost } = require("../hosting-rotation");
const { requireRole } = require("../middleware");

const router = express.Router();
const adminOnly = requireRole("admin");
const HOST_PREVIEW_LIFETIME_MS = 10 * 60 * 1000;

router.get("/", async (req, res) => {
  const includePastEvents = req.query.scope === "all";
  const [rows] = await pool.execute(
    `SELECT events.id, events.title, events.description,
            events.title_en AS titleEn, events.title_wo AS titleWo,
            events.description_en AS descriptionEn, events.description_wo AS descriptionWo,
            events.location, events.starts_at AS startsAt,
            CONCAT(host_member.first_name, ' ', host_member.last_name) AS hostName,
            events.ends_at AS endsAt, events.status
     FROM events
     LEFT JOIN event_hosts ON event_hosts.event_id = events.id
     LEFT JOIN members AS host_member ON host_member.id = event_hosts.member_id
     WHERE events.status = 'published'${includePastEvents ? "" : " AND events.starts_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)"}
     ORDER BY events.starts_at ASC`
  );
  res.json({ events: rows });
});

router.get("/manage", adminOnly, async (req, res) => {
  const [rows] = await pool.execute(
    `SELECT events.id, events.title, events.description,
            events.title_en AS titleEn, events.title_wo AS titleWo,
            events.description_en AS descriptionEn, events.description_wo AS descriptionWo,
            events.location, events.starts_at AS startsAt,
            events.ends_at AS endsAt, events.status, events.created_at AS createdAt,
            CONCAT(host_member.first_name, ' ', host_member.last_name) AS hostName,
            event_hosts.cycle_number AS hostCycle
     FROM events
     LEFT JOIN event_hosts ON event_hosts.event_id = events.id
     LEFT JOIN members AS host_member ON host_member.id = event_hosts.member_id
     ORDER BY events.starts_at DESC`
  );
  res.json({ events: rows });
});

router.post("/:id/host-preview", adminOnly, async (req, res) => {
  const eventId = positiveId(req.params.id, "L’événement");
  const result = await withTransaction(async (connection) => {
    const [events] = await connection.execute(
      "SELECT id, status, starts_at >= UTC_TIMESTAMP() AS isUpcoming FROM events WHERE id = ? FOR UPDATE",
      [eventId]
    );
    if (!events.length) return { error: "Événement introuvable.", status: 404 };
    if (events[0].status !== "published") {
      return { error: "Publiez d’abord l’événement avant de tirer un hôte.", status: 400 };
    }
    if (!Number(events[0].isUpcoming)) {
      return { error: "Impossible de tirer un hôte pour une rencontre passée.", status: 400 };
    }

    const [existingHosts] = await connection.execute(
      `SELECT event_hosts.member_id AS memberId,
              members.first_name AS firstName, members.last_name AS lastName
       FROM event_hosts
       JOIN members ON members.id = event_hosts.member_id
       WHERE event_hosts.event_id = ? LIMIT 1`,
      [eventId]
    );
    if (existingHosts.length) return { alreadyDrawn: true };

    const [rotationRows] = await connection.execute(
      "SELECT cycle_number AS cycleNumber FROM hosting_rotation_state WHERE id = 1 FOR UPDATE"
    );
    if (!rotationRows.length) throw new Error("État du cycle de tirage introuvable.");

    const [members] = await connection.execute(
      "SELECT id, first_name AS firstName, last_name AS lastName FROM members ORDER BY id FOR UPDATE"
    );
    if (!members.length) return { error: "Aucun membre n’est enregistré.", status: 400 };

    const currentCycle = Number(rotationRows[0].cycleNumber);
    const [drawnRows] = await connection.execute(
      "SELECT member_id AS memberId FROM event_hosts WHERE cycle_number = ?",
      [currentCycle]
    );
    const drawnMemberIds = drawnRows.map((row) => row.memberId);
    const eligible = getEligibleHosts(members, drawnMemberIds);
    const draw = selectNextHost(members, drawnMemberIds);
    return {
      host: draw.member,
      eligibleMembers: eligible.members,
      startsNewCycle: eligible.startsNewCycle,
      cycleNumber: currentCycle + Number(eligible.startsNewCycle)
    };
  });

  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  if (result.alreadyDrawn) {
    res.status(409).json({ error: "Un tirage a déjà été effectué pour cette rencontre." });
    return;
  }
  const previewToken = crypto.randomBytes(32).toString("hex");
  if (!req.session.hostDrawPreviews) req.session.hostDrawPreviews = {};
  req.session.hostDrawPreviews[String(eventId)] = {
    token: previewToken,
    memberId: Number(result.host.id),
    cycleNumber: result.cycleNumber,
    createdAt: Date.now()
  };
  res.json({ ...result, previewToken });
});

router.post("/:id/host-draw", adminOnly, async (req, res) => {
  const eventId = positiveId(req.params.id, "L’événement");
  const body = req.body || {};
  if (body.mode !== "random" && body.mode !== "manual") {
    res.status(400).json({ error: "Le mode de désignation est invalide." });
    return;
  }
  const pendingPreview = req.session.hostDrawPreviews
    && req.session.hostDrawPreviews[String(eventId)];
  if (
    !pendingPreview
    || typeof body.previewToken !== "string"
    || body.previewToken !== pendingPreview.token
    || Date.now() - pendingPreview.createdAt > HOST_PREVIEW_LIFETIME_MS
  ) {
    res.status(409).json({ error: "Le tirage est expiré ou invalide. Relancez-le." });
    return;
  }

  const requestedMemberId = body.mode === "manual"
    ? positiveId(body.memberId, "Le membre")
    : pendingPreview.memberId;
  const result = await withTransaction(async (connection) => {
    const [events] = await connection.execute(
      "SELECT id, status, starts_at >= UTC_TIMESTAMP() AS isUpcoming FROM events WHERE id = ? FOR UPDATE",
      [eventId]
    );
    if (!events.length) return { error: "Événement introuvable.", status: 404 };
    if (events[0].status !== "published") {
      return { error: "Publiez d’abord l’événement avant de tirer un hôte.", status: 400 };
    }
    if (!Number(events[0].isUpcoming)) {
      return { error: "Impossible de tirer un hôte pour une rencontre passée.", status: 400 };
    }

    const [existingHosts] = await connection.execute(
      "SELECT member_id FROM event_hosts WHERE event_id = ? LIMIT 1",
      [eventId]
    );
    if (existingHosts.length) return { alreadyDrawn: true };

    const [rotationRows] = await connection.execute(
      "SELECT cycle_number AS cycleNumber FROM hosting_rotation_state WHERE id = 1 FOR UPDATE"
    );
    if (!rotationRows.length) throw new Error("État du cycle de tirage introuvable.");

    const [members] = await connection.execute(
      "SELECT id, first_name AS firstName, last_name AS lastName FROM members ORDER BY id FOR UPDATE"
    );
    const currentCycle = Number(rotationRows[0].cycleNumber);
    const [drawnRows] = await connection.execute(
      "SELECT member_id AS memberId FROM event_hosts WHERE cycle_number = ?",
      [currentCycle]
    );
    const eligible = getEligibleHosts(members, drawnRows.map((row) => row.memberId));
    const cycleNumber = currentCycle + Number(eligible.startsNewCycle);
    if (cycleNumber !== Number(pendingPreview.cycleNumber)) return { stalePreview: true };

    const host = members.find((member) => String(member.id) === String(requestedMemberId));
    if (!host || !eligible.members.some((member) => String(member.id) === String(requestedMemberId))) {
      return { memberNoLongerEligible: true };
    }
    if (!members.length) return { error: "Aucun membre n’est enregistré.", status: 400 };

    if (eligible.startsNewCycle) {
      await connection.execute(
        "UPDATE hosting_rotation_state SET cycle_number = ? WHERE id = 1",
        [cycleNumber]
      );
    }
    await connection.execute(
      `INSERT INTO event_hosts (event_id, member_id, cycle_number, drawn_by)
       VALUES (?, ?, ?, ?)`,
      [eventId, host.id, cycleNumber, req.session.user.id]
    );
    const [notificationResult] = await connection.execute(
      "INSERT INTO member_notifications (member_id, event_id) SELECT id, ? FROM members",
      [eventId]
    );
    return {
      host,
      cycleNumber,
      mode: body.mode,
      notificationsCreated: notificationResult.affectedRows
    };
  });

  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  if (result.alreadyDrawn) {
    delete req.session.hostDrawPreviews[String(eventId)];
    res.status(409).json({ error: "Un tirage a déjà été effectué pour cette rencontre." });
    return;
  }
  if (result.stalePreview) {
    delete req.session.hostDrawPreviews[String(eventId)];
    res.status(409).json({ error: "Le tirage a changé depuis son lancement. Relancez-le." });
    return;
  }
  if (result.memberNoLongerEligible) {
    res.status(409).json({ error: "Le membre choisi n’est plus éligible. Relancez le tirage." });
    return;
  }
  delete req.session.hostDrawPreviews[String(eventId)];
  res.status(201).json(result);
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
