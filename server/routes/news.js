"use strict";

const express = require("express");
const { pool } = require("../db");
const { positiveId, validateNewsArticle } = require("../validation");
const { requireRole } = require("../middleware");

const router = express.Router();
const adminOnly = requireRole("admin");

router.get("/", async (req, res) => {
  const [articles] = await pool.execute(
    `SELECT id, title, category, excerpt, content,
            title_en AS titleEn, title_wo AS titleWo,
            category_en AS categoryEn, category_wo AS categoryWo,
            excerpt_en AS excerptEn, excerpt_wo AS excerptWo,
            content_en AS contentEn, content_wo AS contentWo,
            published_at AS publishedAt
     FROM news_articles
     WHERE status = 'published' AND published_at <= UTC_TIMESTAMP()
     ORDER BY published_at DESC, id DESC`
  );
  res.json({ articles });
});

router.get("/manage", adminOnly, async (req, res) => {
  const [articles] = await pool.execute(
    `SELECT id, title, category, excerpt, content,
            title_en AS titleEn, title_wo AS titleWo,
            category_en AS categoryEn, category_wo AS categoryWo,
            excerpt_en AS excerptEn, excerpt_wo AS excerptWo,
            content_en AS contentEn, content_wo AS contentWo,
            status,
            published_at AS publishedAt, created_at AS createdAt
     FROM news_articles ORDER BY created_at DESC, id DESC`
  );
  res.json({ articles });
});

router.post("/", adminOnly, async (req, res) => {
  const article = validateNewsArticle(req.body || {});
  const publishedAt = article.status === "published" ? new Date() : null;
  const [result] = await pool.execute(
    `INSERT INTO news_articles
      (title, category, excerpt, content, title_en, title_wo, category_en, category_wo,
       excerpt_en, excerpt_wo, content_en, content_wo, status, published_at, created_by)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      article.title,
      article.category,
      article.excerpt,
      article.content,
      article.titleEn,
      article.titleWo,
      article.categoryEn,
      article.categoryWo,
      article.excerptEn,
      article.excerptWo,
      article.contentEn,
      article.contentWo,
      article.status,
      publishedAt,
      req.session.user.id
    ]
  );
  res.status(201).json({ id: result.insertId, ...article, publishedAt });
});

router.patch("/:id", adminOnly, async (req, res) => {
  const id = positiveId(req.params.id, "L’actualité");
  const article = validateNewsArticle(req.body || {});
  const [existing] = await pool.execute("SELECT id FROM news_articles WHERE id = ? LIMIT 1", [id]);
  if (!existing.length) {
    res.status(404).json({ error: "Actualité introuvable." });
    return;
  }
  await pool.execute(
    `UPDATE news_articles
     SET title = ?, category = ?, excerpt = ?, content = ?,
         title_en = ?, title_wo = ?, category_en = ?, category_wo = ?,
         excerpt_en = ?, excerpt_wo = ?, content_en = ?, content_wo = ?, status = ?,
         published_at = CASE
           WHEN ? = 'published' THEN COALESCE(published_at, UTC_TIMESTAMP())
           ELSE NULL
         END
     WHERE id = ?`,
    [
      article.title,
      article.category,
      article.excerpt,
      article.content,
      article.titleEn,
      article.titleWo,
      article.categoryEn,
      article.categoryWo,
      article.excerptEn,
      article.excerptWo,
      article.contentEn,
      article.contentWo,
      article.status,
      article.status,
      id
    ]
  );
  res.json({ id, ...article });
});

router.delete("/:id", adminOnly, async (req, res) => {
  const id = positiveId(req.params.id, "L’actualité");
  const [result] = await pool.execute("DELETE FROM news_articles WHERE id = ?", [id]);
  if (!result.affectedRows) {
    res.status(404).json({ error: "Actualité introuvable." });
    return;
  }
  res.status(204).end();
});

module.exports = { router };
