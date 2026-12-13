"use strict";

process.env.SESSION_SECRET = "test-session-secret-with-more-than-thirty-two-characters";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../server/app");
const { pool } = require("../server/db");

let server;
let baseUrl;

test.before(async () => {
  const app = createApp();
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  await pool.end();
});

test("health endpoint responds without requiring a database-backed session", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("admin API rejects unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/api/admin/dashboard`);
  assert.equal(response.status, 401);

  const administratorsResponse = await fetch(`${baseUrl}/api/admin/administrators`);
  assert.equal(administratorsResponse.status, 401);
});

test("news management API rejects unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/api/news/manage`);
  assert.equal(response.status, 401);
});

test("hosting draws and member notifications require authenticated roles", async () => {
  const previewResponse = await fetch(`${baseUrl}/api/events/1/host-preview`, {
    method: "POST",
    headers: { Origin: baseUrl }
  });
  assert.equal(previewResponse.status, 401);

  const drawResponse = await fetch(`${baseUrl}/api/events/1/host-draw`, {
    method: "POST",
    headers: { Origin: baseUrl }
  });
  assert.equal(drawResponse.status, 401);

  const notificationResponse = await fetch(`${baseUrl}/api/member/notifications`);
  assert.equal(notificationResponse.status, 401);
});

test("profile photo APIs require an authenticated member session", async () => {
  const directoryResponse = await fetch(`${baseUrl}/api/member/directory`);
  assert.equal(directoryResponse.status, 401);

  const coverResponse = await fetch(`${baseUrl}/api/member/profile/cover`, {
    method: "POST",
    headers: {
      Origin: baseUrl,
      "Content-Type": "application/octet-stream"
    },
    body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  });
  assert.equal(coverResponse.status, 401);

  const memberCoverResponse = await fetch(`${baseUrl}/api/member/members/1/cover`);
  assert.equal(memberCoverResponse.status, 401);

  const photoResponse = await fetch(`${baseUrl}/api/member/profile/photo`, {
    method: "POST",
    headers: {
      Origin: baseUrl,
      "Content-Type": "application/octet-stream"
    },
    body: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  });
  assert.equal(photoResponse.status, 401);

  const removeResponse = await fetch(`${baseUrl}/api/member/profile/photo`, {
    method: "DELETE",
    headers: { Origin: baseUrl }
  });
  assert.equal(removeResponse.status, 401);
});

test("the hosting workflow has a dedicated visible section in the admin interface", async () => {
  const response = await fetch(`${baseUrl}/admin.html`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /data-panel-target="hosting-panel"/);
  assert.match(html, /id="hosting-panel"/);
  assert.match(html, /id="hosting-events-table"/);
});

test("the administrator-management panel is present and reserved for superadmins", async () => {
  const response = await fetch(`${baseUrl}/admin.html`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /id="administrators-tab" hidden/);
  assert.match(html, /id="administrators-panel"/);
  assert.match(html, /id="administrator-candidates-table"/);
});

test("member space provides profile photo controls and a member directory", async () => {
  const response = await fetch(`${baseUrl}/membre.html`);
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(html, /id="member-cover-file"/);
  assert.match(html, /id="member-photo-file"/);
  assert.match(html, /id="member-cover-image"/);
  assert.match(html, /id="member-directory"/);
  assert.match(html, /accept="image\/\*"/);
});

test("administrators can switch between member and administration spaces", async () => {
  const [memberResponse, adminResponse, memberScriptResponse] = await Promise.all([
    fetch(`${baseUrl}/membre.html`),
    fetch(`${baseUrl}/admin.html`),
    fetch(`${baseUrl}/js/membre.js`)
  ]);
  const memberHtml = await memberResponse.text();
  const adminHtml = await adminResponse.text();
  const memberScript = await memberScriptResponse.text();

  assert.match(memberHtml, /id="admin-space-link" href="admin\.html">Espace administration/);
  assert.match(adminHtml, /href="membre\.html">Mon espace membre/);
  assert.match(memberScript, /admin-space-link"\)\.hidden = user\.role === "member"/);
});

test("public site is served while backend implementation files are not", async () => {
  const rootResponse = await fetch(baseUrl);
  assert.equal(rootResponse.status, 200);
  assert.match(await rootResponse.text(), /Dahira Massalikoul Jinane/);

  const publicResponse = await fetch(`${baseUrl}/index.html`);
  assert.equal(publicResponse.status, 200);
  assert.match(await publicResponse.text(), /Dahira Massalikoul Jinane/);

  const localizedPages = [
    "index.html", "a-propos.html", "activites.html", "actualites.html", "agenda.html",
    "galerie.html", "contact.html", "adhesion.html", "connexion.html", "membre.html",
    "admin.html", "message-envoye.html"
  ];
  for (const page of localizedPages) {
    const response = await fetch(`${baseUrl}/${page}`);
    assert.equal(response.status, 200, `${page} should be served`);
    assert.match(await response.text(), /src="\.\.\/js\/i18n\.js"/, `${page} should load language support`);
  }
  const i18nScriptResponse = await fetch(`${baseUrl}/js/i18n.js`);
  assert.equal(i18nScriptResponse.status, 200);
  assert.match(await i18nScriptResponse.text(), /Wolof/);

  const newsPageResponse = await fetch(`${baseUrl}/actualites.html`);
  assert.equal(newsPageResponse.status, 200);
  assert.match(await newsPageResponse.text(), /news\.js/);
  const newsScriptResponse = await fetch(`${baseUrl}/js/news.js`);
  assert.equal(newsScriptResponse.status, 200);
  const quickActionsScriptResponse = await fetch(`${baseUrl}/js/quick-actions.js`);
  assert.equal(quickActionsScriptResponse.status, 200);
  const styleResponse = await fetch(`${baseUrl}/css/styles.css`);
  assert.equal(styleResponse.status, 200);
  const galleryPageResponse = await fetch(`${baseUrl}/galerie.html`);
  assert.equal(galleryPageResponse.status, 200);
  assert.match(await galleryPageResponse.text(), /Aucune image provisoire n’est publiée/);
  const membershipPageResponse = await fetch(`${baseUrl}/adhesion.html`);
  assert.equal(membershipPageResponse.status, 200);
  assert.match(await membershipPageResponse.text(), /membership-applications/);
  const activityScriptResponse = await fetch(`${baseUrl}/js/activites.js`);
  assert.equal(activityScriptResponse.status, 200);

  const sourceResponse = await fetch(`${baseUrl}/server/routes/auth.js`);
  assert.equal(sourceResponse.status, 404);
  const manifestResponse = await fetch(`${baseUrl}/package.json`);
  assert.equal(manifestResponse.status, 404);
  const encodedSourceResponse = await fetch(`${baseUrl}/server%5Croutes%5Cauth.js`);
  assert.equal(encodedSourceResponse.status, 404);
});

test("public page footers link safely to the official TikTok account", async () => {
  const publicPages = [
    "index.html", "a-propos.html", "activites.html", "actualites.html",
    "agenda.html", "galerie.html", "contact.html", "adhesion.html"
  ];
  for (const page of publicPages) {
    const response = await fetch(`${baseUrl}/${page}`);
    const html = await response.text();
    assert.match(
      html,
      /<a class="footer-social-link" href="https:\/\/www\.tiktok\.com\/@dahiramassalikouljinane" target="_blank" rel="noopener noreferrer" aria-label="Suivre le Dahira sur TikTok">/,
      `${page} should expose the official TikTok profile as a safe external link`
    );
  }
});

test("French site copy refers to Dahira with masculine articles", async () => {
  const files = [
    "index.html", "a-propos.html", "activites.html", "actualites.html", "agenda.html",
    "galerie.html", "contact.html", "adhesion.html", "connexion.html", "membre.html",
    "admin.html", "message-envoye.html", "js/i18n.js", "js/quick-actions.js"
  ];
  for (const file of files) {
    const response = await fetch(`${baseUrl}/${file}`);
    const content = await response.text();
    assert.doesNotMatch(content, /\b(?:de la|à la|la)\s+dahira\b/i, `${file} should use masculine articles`);
  }
});

test("state-changing API requests reject a foreign origin", async () => {
  const response = await fetch(`${baseUrl}/api/auth/logout`, {
    method: "POST",
    headers: { Origin: "https://example.invalid" }
  });
  assert.equal(response.status, 403);
});

test("contact API validates data before attempting database writes", async () => {
  const response = await fetch(`${baseUrl}/api/contact`, {
    method: "POST",
    headers: {
      Origin: baseUrl,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      name: "Awa",
      email: "invalid",
      subject: "Question",
      message: "Bonjour, j’ai une question."
    })
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /adresse e-mail/);
});

test("membership application API validates data before database writes", async () => {
  const response = await fetch(`${baseUrl}/api/membership-applications`, {
    method: "POST",
    headers: {
      Origin: baseUrl,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      firstName: "Awa",
      lastName: "Ndiaye",
      phone: "",
      email: "awa@example.com"
    })
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /téléphone/);
});

test("membership application administration requires an admin session", async () => {
  const response = await fetch(`${baseUrl}/api/admin/membership-applications`);
  assert.equal(response.status, 401);
});
