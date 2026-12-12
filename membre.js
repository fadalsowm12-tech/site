"use strict";

const memberStatus = document.querySelector("#member-status");
const memberDues = document.querySelector("#member-dues");
const memberEvents = document.querySelector("#member-events");
const memberNotifications = document.querySelector("#member-notifications");

async function memberApi(path, options) {
  const response = await fetch(path, { credentials: "same-origin", ...options });
  const result = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(result.error || "La demande n’a pas abouti.");
  return result;
}

function xof(amount) {
  return `${new Intl.NumberFormat(siteI18n.locale).format(amount)} XOF`;
}

function cell(row, value) {
  const item = document.createElement("td");
  item.textContent = value;
  row.append(item);
}

function renderMemberDues(dues) {
  memberDues.replaceChildren();
  if (!dues.length) {
    const row = document.createElement("tr");
    const item = document.createElement("td");
    item.colSpan = 5;
    item.textContent = siteI18n.t("Aucune cotisation enregistrée pour le moment.");
    row.append(item);
    memberDues.append(row);
    return;
  }
  dues.forEach((due) => {
    const row = document.createElement("tr");
    cell(row, due.period);
    cell(row, xof(due.amountXof));
    cell(row, xof(due.paidXof));
    cell(row, new Intl.DateTimeFormat(siteI18n.locale, { timeZone: "Africa/Dakar" }).format(new Date(`${due.dueDate}T00:00:00Z`)));
    cell(row, siteI18n.t(due.status === "paid" ? "Réglée" : due.status === "partial" ? "Partielle" : "À régler"));
    memberDues.append(row);
  });
}

function renderMemberEvent(event) {
  const article = document.createElement("article");
  article.className = "published-event";
  const title = document.createElement("h2");
  title.textContent = siteI18n.localized(event, "title");
  const description = document.createElement("p");
  const date = new Date(`${event.startsAt.replace(" ", "T")}Z`);
  description.textContent = `${new Intl.DateTimeFormat(siteI18n.locale, { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Dakar" }).format(date)} · ${event.location}`;
  article.append(title, description);
  if (event.hostName) {
    const host = document.createElement("p");
    host.className = "published-event-host";
    host.textContent = `${siteI18n.t("Accueil de la rencontre :")} ${event.hostName}`;
    article.append(host);
  }
  return article;
}

function renderMemberNotifications(notifications) {
  memberNotifications.replaceChildren();
  if (!notifications.length) {
    memberNotifications.textContent = siteI18n.t("Aucune notification pour le moment.");
    return;
  }

  notifications.forEach((notification) => {
    const article = document.createElement("article");
    article.className = "member-notification";
    const heading = document.createElement("h3");
    heading.textContent = siteI18n.t("Résultat du tirage");
    const eventLink = document.createElement("a");
    eventLink.href = `agenda.html#event-${encodeURIComponent(notification.eventId)}`;
    eventLink.textContent = siteI18n.localized(notification, "title");
    const details = document.createElement("p");
    const startsAt = new Date(`${notification.startsAt.replace(" ", "T")}Z`);
    const date = new Intl.DateTimeFormat(siteI18n.locale, {
      dateStyle: "long",
      timeStyle: "short",
      timeZone: "Africa/Dakar"
    }).format(startsAt);
    details.textContent = `${siteI18n.t("Accueil de la rencontre :")} ${notification.hostName} · ${date} · ${notification.location}`;
    article.append(heading, eventLink, details);
    memberNotifications.append(article);
  });
}

function renderMemberCommissions(commissions) {
  memberCommissions.replaceChildren();
  if (!commissions.length) {
    memberCommissions.textContent = siteI18n.t("Aucune commission ne vous est actuellement attribuée.");
    return;
  }
  commissions.forEach((commission) => {
    const article = document.createElement("article");
    article.className = "member-commission-card";
    const title = document.createElement("h3");
    title.textContent = siteI18n.localized(commission, "name");
    const description = document.createElement("p");
    description.textContent = siteI18n.localized(commission, "description") ||
      siteI18n.t("Aucune description n’a été renseignée.");
    article.append(title, description);
    memberCommissions.append(article);
  });
}

const memberCommissions = document.querySelector("#member-commissions");

async function loadMember() {
  try {
    const { user } = await memberApi("/api/auth/me");
    if (user.role !== "member") {
      window.location.assign(user.role === "admin" ? "admin.html" : "connexion.html");
      return;
    }
    window.dispatchEvent(new CustomEvent("site-authenticated", { detail: { role: user.role } }));
    document.querySelector("#member-email").textContent = user.email;
    const [{ member, dues }, { events }, { commissions }, { notifications }] = await Promise.all([
      memberApi("/api/member/summary"),
      memberApi("/api/events"),
      memberApi("/api/member/commissions"),
      memberApi("/api/member/notifications")
    ]);
    document.querySelector("#member-name").textContent = `${member.firstName} ${member.lastName}`;
    document.querySelector("#member-phone").textContent = member.phone || "—";
    document.querySelector("#member-state").textContent = siteI18n.t(member.status === "active" ? "Actif" : "Inactif");
    renderMemberDues(dues);
    renderMemberCommissions(commissions);
    renderMemberNotifications(notifications);
    memberEvents.replaceChildren(...events.map(renderMemberEvent));
    if (!events.length) memberEvents.textContent = "Aucun événement publié pour le moment.";
    const requestedSection = window.location.hash.slice(1);
    if (requestedSection) document.getElementById(requestedSection)?.scrollIntoView();
  } catch (error) {
    if (error.message.includes("connecter")) {
      window.location.assign("connexion.html");
      return;
    }
    memberStatus.hidden = false;
    memberStatus.classList.add("is-error");
    memberStatus.textContent = siteI18n.t(error.message);
  }
}

document.querySelector("#logout-button").addEventListener("click", async () => {
  try {
    await memberApi("/api/auth/logout", { method: "POST" });
    window.location.assign("connexion.html");
  } catch (error) {
    memberStatus.hidden = false;
    memberStatus.classList.add("is-error");
    memberStatus.textContent = siteI18n.t(error.message);
  }
});

loadMember();
window.addEventListener("site-language-change", loadMember);
