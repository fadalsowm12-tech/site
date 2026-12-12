"use strict";

const loginForm = document.querySelector("#login-form");
const loginStatus = document.querySelector("#login-status");
const inviteCard = document.querySelector("#invite-card");
const inviteForm = document.querySelector("#invite-form");
const inviteStatus = document.querySelector("#invite-status");
const inviteToken = new URLSearchParams(window.location.hash.slice(1)).get("invite");

function showAuthStatus(element, message, isError) {
  element.hidden = false;
  element.textContent = message;
  element.classList.toggle("is-error", isError);
}

async function postJson(path, data) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(data)
  });
  const result = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(siteI18n.t(result.error || "La demande n’a pas abouti."));
  return result;
}

if (inviteToken && inviteCard) {
  inviteCard.hidden = false;
  window.history.replaceState(null, "", window.location.pathname);
}

if (loginForm && loginStatus) {
  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(loginForm).entries());
    try {
      const { user } = await postJson("/api/auth/login", values);
      window.location.assign(user.role === "admin" ? "admin.html" : "membre.html");
    } catch (error) {
      showAuthStatus(loginStatus, siteI18n.t(error.message), true);
    }
  });
}

if (inviteForm && inviteStatus && inviteToken) {
  inviteForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(inviteForm).entries());
    if (values.password !== values.confirm) {
      showAuthStatus(inviteStatus, siteI18n.t("Les deux mots de passe ne correspondent pas."), true);
      return;
    }
    try {
      await postJson("/api/auth/accept-invite", { token: inviteToken, password: values.password });
      inviteForm.reset();
      showAuthStatus(inviteStatus, siteI18n.t("Compte activé. Vous pouvez maintenant vous connecter."), false);
    } catch (error) {
      showAuthStatus(inviteStatus, siteI18n.t(error.message), true);
    }
  });
}
