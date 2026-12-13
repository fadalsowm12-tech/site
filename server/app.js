"use strict";

const path = require("node:path");
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const { config } = require("./config");
const { MySQLSessionStore } = require("./session-store");
const { sameOrigin } = require("./middleware");
const { router: authRoutes } = require("./routes/auth");
const { router: eventRoutes } = require("./routes/events");
const { router: newsRoutes } = require("./routes/news");
const { router: contactRoutes } = require("./routes/contact");
const { router: commissionRoutes } = require("./routes/commissions");
const { router: managementRoutes } = require("./routes/management");
const { router: memberRoutes } = require("./routes/member");
const { router: membershipApplicationRoutes } = require("./routes/membership-applications");
const { MemberImageError } = require("./member-image");
const { ValidationError } = require("./validation");

function createApp() {
  const app = express();
  const publicDirectory = path.join(__dirname, "..");
  const pagesDirectory = path.join(publicDirectory, "pages");

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy);
  app.use(helmet());
  app.use(express.json({ limit: "64kb" }));
  app.use(express.urlencoded({ extended: false, limit: "64kb" }));
  app.use(session({
    name: "dahira.sid",
    secret: config.sessionSecret,
    store: new MySQLSessionStore(),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: config.nodeEnv === "production",
      sameSite: "lax",
      maxAge: 8 * 60 * 60 * 1000
    }
  }));
  app.use("/api", sameOrigin);
  app.use("/api/auth", authRoutes);
  app.use("/api/events", eventRoutes);
  app.use("/api/commissions", commissionRoutes);
  app.use("/api/news", newsRoutes);
  app.use("/api/contact", contactRoutes);
  app.use("/api/admin", managementRoutes);
  app.use("/api/member", memberRoutes);
  app.use("/api/membership-applications", membershipApplicationRoutes);

  app.get("/api/health", (req, res) => res.json({ status: "ok" }));
  app.use("/api", (req, res) => res.status(404).json({ error: "Ressource API introuvable." }));
  app.use((req, res, next) => {
    let requestPath;
    try {
      requestPath = decodeURIComponent(req.path).replace(/\\/g, "/");
    } catch (error) {
      res.status(400).send("Chemin invalide.");
      return;
    }
    const segments = requestPath.split("/").filter(Boolean).map((segment) => segment.toLowerCase());
    const privateDirectories = new Set(["server", "scripts", "database", "node_modules", ".git"]);
    const privateFiles = new Set([
      "package.json",
      "package-lock.json",
      "readme.md",
      ".env.example",
      ".gitignore",
      "_headers"
    ]);
    if (segments.some((segment) => privateDirectories.has(segment)) ||
        (segments.length === 1 && privateFiles.has(segments[0]))) {
      res.status(404).send("Page introuvable.");
      return;
    }
    next();
  });
  app.use(express.static(pagesDirectory, { index: "index.html", dotfiles: "ignore" }));
  app.use(express.static(publicDirectory, { index: "index.html", dotfiles: "ignore" }));
  app.use((req, res) => res.status(404).send("Page introuvable."));

  app.use((error, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error instanceof ValidationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof MemberImageError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error && error.type === "entity.parse.failed") {
      res.status(400).json({ error: "Le corps de la requête JSON est invalide." });
      return;
    }
    if (error && error.type === "entity.too.large") {
      res.status(413).json({
        error: ["/api/member/profile/photo", "/api/member/profile/cover"].includes(req.path)
          ? "La photo ne doit pas dépasser 5 Mo."
          : "La requête dépasse la taille autorisée."
      });
      return;
    }
    if (error && error.code === "ER_DUP_ENTRY") {
      res.status(409).json({ error: "Cette donnée existe déjà." });
      return;
    }
    if (error && error.code === "ER_NO_REFERENCED_ROW_2") {
      res.status(400).json({ error: "La référence sélectionnée n’existe pas." });
      return;
    }
    console.error("Erreur de requête:", error);
    res.status(500).json({ error: "Une erreur interne est survenue. Réessayez plus tard." });
  });

  return app;
}

module.exports = { createApp };
