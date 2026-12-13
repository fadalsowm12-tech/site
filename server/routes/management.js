"use strict";

const crypto = require("node:crypto");
const express = require("express");
const { pool, withTransaction } = require("../db");
const {
  positiveId,
  validateCommission,
  validateDue,
  validateMembershipApplicationStatus,
  validateMembershipApplication,
  validateMember,
  validatePayment
} = require("../validation");
const { requireRole } = require("../middleware");
const {
  ADMIN_ACCOUNT_LIMIT,
  SUPERADMIN_ACCOUNT_LIMIT,
  roleChangeError
} = require("../admin-roles");

const router = express.Router();
router.use(requireRole("admin"));
const superadminOnly = requireRole("superadmin");

router.get("/dashboard", async (req, res) => {
  const [[memberRows], [eventRows], [messageRows], [financeRows], [applicationRows]] = await Promise.all([
    pool.query("SELECT COUNT(*) AS total, SUM(status = 'active') AS active FROM members"),
    pool.query("SELECT COUNT(*) AS upcoming FROM events WHERE status = 'published' AND starts_at >= UTC_TIMESTAMP()"),
    pool.query("SELECT COUNT(*) AS unread FROM contact_messages WHERE status = 'new'"),
    pool.query(
      `SELECT
         (SELECT COALESCE(SUM(amount_xof), 0) FROM dues) AS totalDue,
         (SELECT COALESCE(SUM(amount_xof), 0) FROM payments) AS totalPaid`
    ),
    pool.query("SELECT COUNT(*) AS pending FROM membership_applications WHERE status = 'pending'")
  ]);
  res.json({
    members: { total: Number(memberRows[0].total), active: Number(memberRows[0].active || 0) },
    upcomingEvents: Number(eventRows[0].upcoming),
    unreadMessages: Number(messageRows[0].unread),
    pendingMembershipApplications: Number(applicationRows[0].pending),
    finances: {
      totalDueXof: Number(financeRows[0].totalDue),
      totalPaidXof: Number(financeRows[0].totalPaid)
    }
  });
});

router.get("/members", async (req, res) => {
  const [members] = await pool.query(
    `SELECT m.id, m.first_name AS firstName, m.last_name AS lastName,
            m.phone, m.status, m.joined_at AS joinedAt, u.email, u.role AS userRole,
            c.id AS commissionId, c.name AS commissionName,
            c.name_en AS commissionNameEn, c.name_wo AS commissionNameWo
     FROM members m
     LEFT JOIN users u ON u.id = m.user_id
     LEFT JOIN commissions c ON c.id = m.commission_id
     ORDER BY m.last_name, m.first_name`
  );
  res.json({ members });
});

router.get("/administrators", superadminOnly, async (req, res) => {
  const [[administrators], [candidates], [counts]] = await Promise.all([
    pool.query(
      `SELECT users.id AS userId, users.email, users.role, users.is_active AS isActive,
              members.id AS memberId, members.first_name AS firstName,
              members.last_name AS lastName, members.status AS memberStatus
       FROM users
       LEFT JOIN members ON members.user_id = users.id
       WHERE users.role IN ('admin', 'superadmin')
       ORDER BY users.role DESC, users.email`
    ),
    pool.query(
      `SELECT users.id AS userId, members.id AS memberId, members.first_name AS firstName,
              members.last_name AS lastName, users.email
       FROM members
       JOIN users ON users.id = members.user_id
       WHERE members.status = 'active' AND users.role = 'member' AND users.is_active = TRUE
       ORDER BY members.last_name, members.first_name`
    ),
    pool.query(
      `SELECT COUNT(*) AS administratorCount,
              SUM(role = 'superadmin') AS superadminCount
       FROM users WHERE role IN ('admin', 'superadmin')`
    )
  ]);
  res.json({
    administrators,
    candidates,
    limits: {
      administrators: ADMIN_ACCOUNT_LIMIT,
      superadmins: SUPERADMIN_ACCOUNT_LIMIT,
      currentAdministrators: Number(counts[0].administratorCount),
      currentSuperadmins: Number(counts[0].superadminCount || 0)
    }
  });
});

router.patch("/administrators/:id", superadminOnly, async (req, res) => {
  const userId = positiveId(req.params.id, "Le compte");
  const targetRole = (req.body || {}).role;
  if (!["member", "admin", "superadmin"].includes(targetRole)) {
    res.status(400).json({ error: "Le rôle demandé est invalide." });
    return;
  }
  if (Number(userId) === Number(req.session.user.id)) {
    res.status(400).json({ error: "Vous ne pouvez pas modifier votre propre rôle." });
    return;
  }

  const result = await withTransaction(async (connection) => {
    const [roleState] = await connection.execute(
      "SELECT id FROM administrator_role_state WHERE id = 1 FOR UPDATE"
    );
    if (!roleState.length) {
      return { error: "Le verrou des rôles administrateur est indisponible.", status: 503 };
    }
    const [users] = await connection.execute(
      "SELECT id, role, is_active AS isActive FROM users WHERE id = ? FOR UPDATE",
      [userId]
    );
    if (!users.length) return { error: "Compte utilisateur introuvable.", status: 404 };
    const currentRole = users[0].role;
    if (!["member", "admin", "superadmin"].includes(currentRole)) {
      return { error: "Le rôle actuel du compte est invalide.", status: 409 };
    }
    if (currentRole === targetRole) return { role: targetRole };

    if (targetRole !== "member") {
      if (!users[0].isActive) {
        return { error: "Un compte désactivé ne peut pas être administrateur.", status: 400 };
      }
      const [members] = await connection.execute(
        "SELECT id FROM members WHERE user_id = ? AND status = 'active' LIMIT 1 FOR UPDATE",
        [userId]
      );
      if (!members.length) {
        return { error: "Seul un membre actif disposant d’un compte peut devenir administrateur.", status: 400 };
      }
    } else if (currentRole !== "member") {
      const [members] = await connection.execute(
        "SELECT id FROM members WHERE user_id = ? LIMIT 1 FOR UPDATE",
        [userId]
      );
      if (!members.length) {
        return { error: "Associez d’abord une fiche membre à ce compte avant de le rétrograder.", status: 409 };
      }
    }

    const [[counts]] = await connection.query(
      `SELECT COUNT(*) AS administratorCount,
              SUM(role = 'superadmin') AS superadminCount,
              SUM(role = 'superadmin' AND is_active = TRUE) AS activeSuperadminCount
       FROM users WHERE role IN ('admin', 'superadmin')`
    );
    const error = roleChangeError(currentRole, targetRole, {
      adminCount: Number(counts.administratorCount),
      superadminCount: Number(counts.superadminCount || 0),
      activeSuperadminCount: Number(counts.activeSuperadminCount || 0),
      currentAccountIsActive: Boolean(users[0].isActive)
    });
    if (error) return { error, status: 409 };

    await connection.execute("UPDATE users SET role = ? WHERE id = ?", [targetRole, userId]);
    return { role: targetRole };
  });

  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.json({ userId, role: result.role });
});

router.post("/administrators/:id/member-profile", superadminOnly, async (req, res) => {
  const userId = positiveId(req.params.id, "Le compte");
  const profile = validateMembershipApplication(req.body || {});
  const result = await withTransaction(async (connection) => {
    const [users] = await connection.execute(
      "SELECT id, role, is_active FROM users WHERE id = ? AND role IN ('admin', 'superadmin') FOR UPDATE",
      [userId]
    );
    if (!users.length) return { error: "Compte administrateur introuvable.", status: 404 };
    const [existingMembers] = await connection.execute(
      "SELECT id FROM members WHERE user_id = ? LIMIT 1 FOR UPDATE",
      [userId]
    );
    if (existingMembers.length) return { error: "Ce compte possède déjà une fiche membre.", status: 409 };

    const [created] = await connection.execute(
      `INSERT INTO members
        (user_id, first_name, last_name, phone, status, joined_at)
       VALUES (?, ?, ?, ?, ?, UTC_DATE())`,
      [
        userId, profile.firstName, profile.lastName, profile.phone,
        users[0].is_active ? "active" : "inactive"
      ]
    );
    return { memberId: created.insertId };
  });
  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ userId, memberId: result.memberId });
});

router.post("/members", async (req, res) => {
  const member = validateMember(req.body || {});
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const created = await withTransaction(async (connection) => {
    const [userResult] = await connection.execute(
      "INSERT INTO users (email, password_hash, role) VALUES (?, NULL, 'member')",
      [member.email]
    );
    const [memberResult] = await connection.execute(
      `INSERT INTO members (user_id, commission_id, first_name, last_name, phone, joined_at)
       VALUES (?, ?, ?, ?, ?, UTC_DATE())`,
      [userResult.insertId, member.commissionId, member.firstName, member.lastName, member.phone]
    );
    await connection.execute(
      `INSERT INTO invite_tokens (user_id, token_hash, expires_at, created_by)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 48 HOUR), ?)`,
      [userResult.insertId, tokenHash, req.session.user.id]
    );
    return { memberId: memberResult.insertId, userId: userResult.insertId };
  });

  res.status(201).json({
    ...created,
    invitationToken: token,
    invitationExpiresInHours: 48,
    warning: "Transmettez ce lien d’invitation au membre par un canal privé. Le jeton ne sera plus affiché."
  });
});

router.patch("/members/:id", async (req, res) => {
  const id = positiveId(req.params.id, "Le membre");
  const body = req.body || {};
  const member = validateMember(body);
  const status = body.status;
  if (!["active", "inactive"].includes(status)) {
    res.status(400).json({ error: "Le statut du membre est invalide." });
    return;
  }

  const result = await withTransaction(async (connection) => {
    const [roleState] = await connection.execute(
      "SELECT id FROM administrator_role_state WHERE id = 1 FOR UPDATE"
    );
    if (!roleState.length) return { error: "Le verrou des rôles administrateur est indisponible.", status: 503 };
    const [members] = await connection.execute(
      `SELECT members.user_id, users.role AS userRole, users.is_active AS userIsActive
       FROM members LEFT JOIN users ON users.id = members.user_id
       WHERE members.id = ? FOR UPDATE`,
      [id]
    );
    if (!members.length) return false;
    if (
      req.session.user.role !== "superadmin"
      && ["admin", "superadmin"].includes(members[0].userRole)
    ) {
      return { forbidden: true };
    }
    if (
      status === "inactive"
      && members[0].userRole === "superadmin"
      && members[0].userIsActive
    ) {
      const [[counts]] = await connection.query(
        "SELECT COUNT(*) AS activeSuperadmins FROM users WHERE role = 'superadmin' AND is_active = TRUE"
      );
      if (Number(counts.activeSuperadmins) <= 1) return { lastSuperadmin: true };
    }
    if (members[0].user_id) {
      await connection.execute(
        "UPDATE users SET email = ?, is_active = ? WHERE id = ?",
        [member.email, status === "active", members[0].user_id]
      );
    }
    await connection.execute(
      `UPDATE members SET first_name = ?, last_name = ?, phone = ?,
       commission_id = ?, status = ? WHERE id = ?`,
      [member.firstName, member.lastName, member.phone, member.commissionId, status, id]
    );
    if (status === "inactive" && members[0].user_id) {
      await connection.execute(
        "DELETE FROM sessions WHERE JSON_UNQUOTE(JSON_EXTRACT(data, '$.user.id')) = ?",
        [String(members[0].user_id)]
      );
    }
    return { updated: true };
  });
  if (!result) {
    res.status(404).json({ error: "Membre introuvable." });
    return;
  }
  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  if (result.forbidden) {
    res.status(403).json({ error: "Seul un superadmin peut modifier le compte d’un administrateur." });
    return;
  }
  if (result.lastSuperadmin) {
    res.status(409).json({ error: "Il doit rester au moins un superadmin actif." });
    return;
  }
  res.json({ id, status, commissionId: member.commissionId });
});

router.post("/members/:id/reinvite", async (req, res) => {
  const id = positiveId(req.params.id, "Le membre");
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
  const result = await withTransaction(async (connection) => {
    const [rows] = await connection.execute(
      `SELECT u.id AS userId
       FROM members m JOIN users u ON u.id = m.user_id
       WHERE m.id = ? AND m.status = 'active' AND u.is_active = TRUE AND u.role = 'member'
       FOR UPDATE`,
      [id]
    );
    if (!rows.length) return false;
    await connection.execute(
      "UPDATE invite_tokens SET used_at = UTC_TIMESTAMP() WHERE user_id = ? AND used_at IS NULL",
      [rows[0].userId]
    );
    await connection.execute(
      `INSERT INTO invite_tokens (user_id, token_hash, expires_at, created_by)
       VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 48 HOUR), ?)`,
      [rows[0].userId, tokenHash, req.session.user.id]
    );
    return true;
  });
  if (!result) {
    res.status(404).json({ error: "Membre actif introuvable." });
    return;
  }
  res.json({
    invitationToken: token,
    invitationExpiresInHours: 48,
    warning: "Transmettez ce nouveau lien par un canal privé. L’ancien lien est maintenant invalidé."
  });
});

router.get("/commissions", async (req, res) => {
  const [commissions] = await pool.query(
    `SELECT c.id, c.name, c.description,
            c.name_en AS nameEn, c.name_wo AS nameWo,
            c.description_en AS descriptionEn, c.description_wo AS descriptionWo,
            c.created_at AS createdAt,
            COUNT(m.id) AS memberCount
     FROM commissions c
     LEFT JOIN members m ON m.commission_id = c.id
     GROUP BY c.id ORDER BY c.name`
  );
  res.json({ commissions });
});

router.post("/commissions", async (req, res) => {
  const commission = validateCommission(req.body || {});
  const [result] = await pool.execute(
    `INSERT INTO commissions (name, description, name_en, name_wo, description_en, description_wo)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      commission.name, commission.description, commission.nameEn, commission.nameWo,
      commission.descriptionEn, commission.descriptionWo
    ]
  );
  res.status(201).json({ id: result.insertId, ...commission });
});

router.patch("/commissions/:id", async (req, res) => {
  const id = positiveId(req.params.id, "La commission");
  const commission = validateCommission(req.body || {});
  const [existing] = await pool.execute("SELECT id FROM commissions WHERE id = ? LIMIT 1", [id]);
  if (!existing.length) {
    res.status(404).json({ error: "Commission introuvable." });
    return;
  }
  await pool.execute(
    `UPDATE commissions
     SET name = ?, description = ?, name_en = ?, name_wo = ?,
         description_en = ?, description_wo = ?
     WHERE id = ?`,
    [
      commission.name, commission.description, commission.nameEn, commission.nameWo,
      commission.descriptionEn, commission.descriptionWo, id
    ]
  );
  res.json({ id, ...commission });
});

router.delete("/commissions/:id", async (req, res) => {
  const id = positiveId(req.params.id, "La commission");
  const [result] = await pool.execute("DELETE FROM commissions WHERE id = ?", [id]);
  if (!result.affectedRows) {
    res.status(404).json({ error: "Commission introuvable." });
    return;
  }
  res.status(204).end();
});

router.get("/dues", async (req, res) => {
  const [dues] = await pool.query(
    `SELECT d.id, d.member_id AS memberId, d.period, d.amount_xof AS amountXof,
            d.due_date AS dueDate, m.first_name AS firstName, m.last_name AS lastName,
            COALESCE(SUM(p.amount_xof), 0) AS paidXof
     FROM dues d
     JOIN members m ON m.id = d.member_id
     LEFT JOIN payments p ON p.due_id = d.id
     GROUP BY d.id, d.member_id, d.period, d.amount_xof, d.due_date, m.first_name, m.last_name
     ORDER BY d.period DESC, m.last_name, m.first_name`
  );
  res.json({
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

router.post("/dues", async (req, res) => {
  const due = validateDue(req.body || {});
  const [result] = await pool.execute(
    `INSERT INTO dues (member_id, period, amount_xof, due_date, created_by)
     VALUES (?, ?, ?, ?, ?)`,
    [due.memberId, due.period, due.amountXof, due.dueDate, req.session.user.id]
  );
  res.status(201).json({ id: result.insertId, ...due });
});

router.get("/payments", async (req, res) => {
  const [payments] = await pool.query(
    `SELECT p.id, p.due_id AS dueId, p.amount_xof AS amountXof,
            p.method, p.reference, p.paid_at AS paidAt,
            m.first_name AS firstName, m.last_name AS lastName, d.period
     FROM payments p
     JOIN dues d ON d.id = p.due_id
     JOIN members m ON m.id = d.member_id
     ORDER BY p.paid_at DESC`
  );
  res.json({ payments });
});

router.post("/payments", async (req, res) => {
  const payment = validatePayment(req.body || {});
  const result = await withTransaction(async (connection) => {
    const [dues] = await connection.execute(
      "SELECT id, amount_xof AS amountXof FROM dues WHERE id = ? FOR UPDATE",
      [payment.dueId]
    );
    if (!dues.length) return { error: "Cotisation introuvable.", status: 404 };

    const [totals] = await connection.execute(
      "SELECT COALESCE(SUM(amount_xof), 0) AS paidXof FROM payments WHERE due_id = ?",
      [payment.dueId]
    );
    const remaining = Number(dues[0].amountXof) - Number(totals[0].paidXof);
    if (payment.amountXof > remaining) {
      return { error: `Le montant dépasse le solde restant de ${remaining} XOF.`, status: 400 };
    }

    const [insert] = await connection.execute(
      `INSERT INTO payments (due_id, amount_xof, method, reference, paid_at, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [payment.dueId, payment.amountXof, payment.method, payment.reference, payment.paidAt, req.session.user.id]
    );
    return { id: insert.insertId };
  });

  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  res.status(201).json({ id: result.id, ...payment });
});

router.get("/messages", async (req, res) => {
  const [messages] = await pool.query(
    `SELECT id, name, email, phone, subject, message, status, created_at AS createdAt
     FROM contact_messages ORDER BY created_at DESC LIMIT 500`
  );
  res.json({ messages });
});

router.patch("/messages/:id", async (req, res) => {
  const id = positiveId(req.params.id, "Le message");
  const status = (req.body || {}).status;
  if (!["new", "read", "archived"].includes(status)) {
    res.status(400).json({ error: "Le statut du message est invalide." });
    return;
  }
  const [existing] = await pool.execute("SELECT id FROM contact_messages WHERE id = ? LIMIT 1", [id]);
  if (!existing.length) {
    res.status(404).json({ error: "Message introuvable." });
    return;
  }
  await pool.execute("UPDATE contact_messages SET status = ? WHERE id = ?", [status, id]);
  res.json({ id, status });
});

router.get("/membership-applications", async (req, res) => {
  const [applications] = await pool.query(
    `SELECT id, first_name AS firstName, last_name AS lastName, phone, email,
            address, motivation, status, created_at AS createdAt
     FROM membership_applications
     ORDER BY CASE status
       WHEN 'pending' THEN 0
       WHEN 'reviewing' THEN 1
       WHEN 'approved' THEN 2
       ELSE 3
     END, created_at DESC
     LIMIT 500`
  );
  res.json({ applications });
});

router.patch("/membership-applications/:id", async (req, res) => {
  const id = positiveId(req.params.id, "La demande");
  const status = validateMembershipApplicationStatus(req.body || {});
  const [result] = await pool.execute(
    `UPDATE membership_applications
     SET status = ?,
         reviewed_by = CASE WHEN ? IN ('approved', 'rejected') THEN ? ELSE NULL END,
         reviewed_at = CASE WHEN ? IN ('approved', 'rejected') THEN UTC_TIMESTAMP() ELSE NULL END
     WHERE id = ?`,
    [
      status,
      status,
      req.session.user.id,
      status,
      id
    ]
  );
  if (!result.affectedRows) {
    const [existing] = await pool.execute("SELECT id FROM membership_applications WHERE id = ? LIMIT 1", [id]);
    if (!existing.length) {
      res.status(404).json({ error: "Demande d’adhésion introuvable." });
      return;
    }
  }
  res.json({ id, status });
});

module.exports = { router };
