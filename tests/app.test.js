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
});

test("news management API rejects unauthenticated requests", async () => {
  const response = await fetch(`${baseUrl}/api/news/manage`);
  assert.equal(response.status, 401);
});

test("public site is served while backend implementation files are not", async () => {
  const publicResponse = await fetch(`${baseUrl}/index.html`);
  assert.equal(publicResponse.status, 200);
  assert.match(await publicResponse.text(), /Dahira Massalikoul Jinane/);

  const newsPageResponse = await fetch(`${baseUrl}/actualites.html`);
  assert.equal(newsPageResponse.status, 200);
  assert.match(await newsPageResponse.text(), /news\.js/);
  const newsScriptResponse = await fetch(`${baseUrl}/news.js`);
  assert.equal(newsScriptResponse.status, 200);
  const quickActionsScriptResponse = await fetch(`${baseUrl}/quick-actions.js`);
  assert.equal(quickActionsScriptResponse.status, 200);
  const galleryPageResponse = await fetch(`${baseUrl}/galerie.html`);
  assert.equal(galleryPageResponse.status, 200);
  assert.match(await galleryPageResponse.text(), /Aucune image provisoire n’est publiée/);
  const membershipPageResponse = await fetch(`${baseUrl}/adhesion.html`);
  assert.equal(membershipPageResponse.status, 200);
  assert.match(await membershipPageResponse.text(), /membership-applications/);
  const activityScriptResponse = await fetch(`${baseUrl}/activites.js`);
  assert.equal(activityScriptResponse.status, 200);

  const sourceResponse = await fetch(`${baseUrl}/server/routes/auth.js`);
  assert.equal(sourceResponse.status, 404);
  const manifestResponse = await fetch(`${baseUrl}/package.json`);
  assert.equal(manifestResponse.status, 404);
  const encodedSourceResponse = await fetch(`${baseUrl}/server%5Croutes%5Cauth.js`);
  assert.equal(encodedSourceResponse.status, 404);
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
