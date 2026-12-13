"use strict";

const adminStatus = document.querySelector("#admin-status");
const eventForm = document.querySelector("#event-form");
const newsForm = document.querySelector("#news-form");
const memberForm = document.querySelector("#member-form");
const commissionForm = document.querySelector("#commission-form");
const dueForm = document.querySelector("#due-form");
const paymentForm = document.querySelector("#payment-form");
const hostDrawDialog = document.querySelector("#host-draw-dialog");
const hostDrawForm = document.querySelector("#host-draw-form");

const state = {
  members: [], commissions: [], dues: [], events: [], articles: [], applications: [],
  administrators: [], administratorCandidates: [], administratorLimits: null,
  currentUserId: null, isSuperadmin: false, hostDrawPreview: null
};

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;"
  })[character]);
}

function resetMemberForm() {
  memberForm.reset();
  setFormValue(memberForm, "id", "");
  document.querySelector("#member-form-title").textContent = "Ajouter un membre";
  document.querySelector("#member-submit").textContent = "Créer et inviter";
  document.querySelector("#member-status-field").hidden = true;
  document.querySelector("#member-cancel").hidden = true;
}

function showStatus(element, message, isError) {
  element.hidden = false;
  element.textContent = message;
  element.classList.toggle("is-error", isError);
}

function showAdminMessage(message, isError) {
  showStatus(adminStatus, message, isError);
}

async function api(path, options) {
  const response = await fetch(`/api${path}`, {
    credentials: "same-origin",
    ...options,
    headers: {
      Accept: "application/json",
      ...(options && options.body ? { "Content-Type": "application/json" } : {}),
      ...(options && options.headers ? options.headers : {})
    }
  });
  const result = response.status === 204 ? {} : await response.json();
  if (!response.ok) throw new Error(result.error || "La demande n’a pas abouti.");
  return result;
}

function jsonOptions(method, body) {
  return { method, body: JSON.stringify(body) };
}

function xof(amount) {
  return `${new Intl.NumberFormat(siteI18n.locale).format(Number(amount) || 0)} XOF`;
}

function formatDate(value, options) {
  if (!value) return "—";
  const dateValue = String(value).replace(" ", "T");
  const date = new Date(dateValue.length === 10 ? `${dateValue}T00:00:00Z` : `${dateValue}Z`);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat(siteI18n.locale, { ...options, timeZone: "Africa/Dakar" }).format(date);
}

function cell(row, value) {
  const item = document.createElement("td");
  item.textContent = value;
  row.append(item);
}

function setFormValue(form, name, value) {
  form.elements.namedItem(name).value = value ?? "";
}

function toLocalInput(value) {
  return value ? String(value).replace(" ", "T").slice(0, 16) : "";
}

function isUpcomingEvent(event) {
  const startsAt = new Date(`${String(event.startsAt).replace(" ", "T")}Z`);
  return startsAt.getTime() >= Date.now();
}

function localNowInput() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Dakar",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23"
  }).formatToParts(new Date()).reduce((values, part) => {
    if (part.type !== "literal") values[part.type] = part.value;
    return values;
  }, {});
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

async function loadDashboard() {
  const data = await api("/admin/dashboard");
  const cards = [
    ["Membres", `${data.members.active} actifs / ${data.members.total}`],
    ["Événements publiés à venir", data.upcomingEvents],
    ["Nouveaux messages", data.unreadMessages],
    ["Demandes d’adhésion à examiner", data.pendingMembershipApplications],
    ["Cotisations enregistrées", xof(data.finances.totalDueXof)],
    ["Paiements enregistrés", xof(data.finances.totalPaidXof)]
  ];
  document.querySelector("#dashboard-cards").innerHTML = cards.map(([label, value]) =>
    `<article class="admin-stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></article>`
  ).join("");
}

async function loadEvents() {
  const { events } = await api("/events/manage");
  state.events = events;
  const table = document.querySelector("#events-table");
  table.innerHTML = events.length ? events.map((event) => `
    <tr>
      <td>${escapeHtml(siteI18n.localized(event, "title"))}</td>
      <td>${escapeHtml(formatDate(event.startsAt, { dateStyle: "medium", timeStyle: "short" }))}</td>
      <td>${escapeHtml(event.location)}</td>
      <td><span class="status-pill">${event.status === "published" ? "Publié" : "Brouillon"}</span></td>
      <td>${escapeHtml(event.hostName || "Hôte non désigné")}</td>
      <td class="row-actions">
        <button type="button" class="small-button" data-edit-event="${Number(event.id)}">Modifier</button>
        <button type="button" class="small-button danger-button" data-delete-event="${Number(event.id)}">Supprimer</button>
      </td>
    </tr>`).join("") : '<tr><td colspan="6">Aucun événement enregistré.</td></tr>';
  renderHostingEvents(events);
}

function renderHostingEvents(events) {
  const upcomingEvents = events
    .filter((event) => event.status === "published" && isUpcomingEvent(event))
    .sort((left, right) => {
      const leftTime = new Date(`${String(left.startsAt).replace(" ", "T")}Z`).getTime();
      const rightTime = new Date(`${String(right.startsAt).replace(" ", "T")}Z`).getTime();
      return leftTime - rightTime;
    });
  document.querySelector("#hosting-events-table").innerHTML = upcomingEvents.length
    ? upcomingEvents.map((event) => `
      <tr>
        <td>${escapeHtml(siteI18n.localized(event, "title"))}</td>
        <td>${escapeHtml(formatDate(event.startsAt, { dateStyle: "medium", timeStyle: "short" }))}</td>
        <td>${escapeHtml(event.location)}</td>
        <td>${escapeHtml(event.hostName || siteI18n.t("En attente de désignation"))}</td>
        <td class="row-actions">
          ${event.hostName
            ? `<span class="status-pill">${escapeHtml(siteI18n.t("Déjà désigné"))}</span>`
            : `<button type="button" class="small-button" data-host-preview="${Number(event.id)}">${escapeHtml(siteI18n.t("Lancer le tirage"))}</button>`}
        </td>
      </tr>`).join("")
    : `<tr><td colspan="5">${siteI18n.t("Aucune rencontre publiée à venir.")}</td></tr>`;
}

function updateHostDrawMode() {
  const isManual = document.querySelector("#host-assignment-mode").value === "manual";
  document.querySelector("#host-random-preview").hidden = isManual;
  document.querySelector("#host-manual-choice").hidden = !isManual;
  document.querySelector("#host-member-choice").required = isManual;
}

function openHostDrawDialog(eventItem, preview) {
  state.hostDrawPreview = {
    eventId: eventItem.id,
    previewToken: preview.previewToken
  };
  document.querySelector("#host-draw-event").textContent = [
    siteI18n.localized(eventItem, "title"),
    formatDate(eventItem.startsAt, { dateStyle: "medium", timeStyle: "short" }),
    eventItem.location
  ].filter(Boolean).join(" · ");
  document.querySelector("#host-preview-name").textContent =
    `${preview.host.firstName} ${preview.host.lastName}`;
  document.querySelector("#host-draw-cycle").textContent = preview.startsNewCycle
    ? `${siteI18n.t("Le cycle suivant commencera après validation.")} ${siteI18n.t("Cycle :")} ${preview.cycleNumber}`
    : `${siteI18n.t("Cycle actuel :")} ${preview.cycleNumber}`;

  const memberSelect = document.querySelector("#host-member-choice");
  memberSelect.replaceChildren(new Option(siteI18n.t("Choisir un membre"), ""));
  preview.eligibleMembers.forEach((member) => {
    memberSelect.add(new Option(`${member.firstName} ${member.lastName}`, String(member.id)));
  });
  document.querySelector("#host-assignment-mode").value = "random";
  document.querySelector("#host-draw-status").hidden = true;
  updateHostDrawMode();
  hostDrawDialog.showModal();
}

async function launchHostPreview(drawButton) {
  const eventItem = state.events.find((item) => String(item.id) === drawButton.dataset.hostPreview);
  if (!eventItem) {
    showAdminMessage(siteI18n.t("Événement introuvable."), true);
    return;
  }
  drawButton.disabled = true;
  try {
    const preview = await api(
      `/events/${encodeURIComponent(eventItem.id)}/host-preview`,
      { method: "POST" }
    );
    openHostDrawDialog(eventItem, preview);
  } catch (error) {
    showAdminMessage(siteI18n.t(error.message), true);
  } finally {
    drawButton.disabled = false;
  }
}

hostDrawDialog.addEventListener("close", () => {
  state.hostDrawPreview = null;
  hostDrawForm.reset();
  document.querySelector("#host-draw-status").hidden = true;
  updateHostDrawMode();
});

document.querySelector("#host-assignment-mode").addEventListener("change", updateHostDrawMode);
document.querySelector("#host-draw-cancel").addEventListener("click", () => hostDrawDialog.close());

hostDrawForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const preview = state.hostDrawPreview;
  if (!preview) return;

  const mode = document.querySelector("#host-assignment-mode").value;
  const body = { mode, previewToken: preview.previewToken };
  if (mode === "manual") body.memberId = document.querySelector("#host-member-choice").value;

  const submitButton = document.querySelector("#host-draw-confirm");
  submitButton.disabled = true;
  try {
    const result = await api(
      `/events/${encodeURIComponent(preview.eventId)}/host-draw`,
      jsonOptions("POST", body)
    );
    hostDrawDialog.close();
    showAdminMessage(
      `${siteI18n.t("Hôte désigné :")} ${result.host.firstName} ${result.host.lastName}. ` +
      `${siteI18n.t("Notifications créées :")} ${result.notificationsCreated}.`
    );
    await loadEvents();
  } catch (error) {
    showStatus(document.querySelector("#host-draw-status"), siteI18n.t(error.message), true);
  } finally {
    submitButton.disabled = false;
  }
});

async function loadArticles() {
  const { articles } = await api("/news/manage");
  state.articles = articles;
  document.querySelector("#news-table").innerHTML = articles.length ? articles.map((article) => `
    <tr>
      <td>${escapeHtml(siteI18n.localized(article, "title"))}</td>
      <td>${escapeHtml(siteI18n.localized(article, "category"))}</td>
      <td><span class="status-pill">${article.status === "published" ? "Publié" : "Brouillon"}</span></td>
      <td class="row-actions">
        <button type="button" class="small-button" data-edit-news="${Number(article.id)}">Modifier</button>
        <button type="button" class="small-button danger-button" data-delete-news="${Number(article.id)}">Supprimer</button>
      </td>
    </tr>`).join("") : '<tr><td colspan="4">Aucune actualité enregistrée.</td></tr>';
}

async function loadCommissions() {
  const { commissions } = await api("/admin/commissions");
  state.commissions = commissions;
  document.querySelector("#commissions-table").innerHTML = commissions.length ? commissions.map((commission) => `
    <tr>
      <td>${escapeHtml(siteI18n.localized(commission, "name"))}</td>
      <td>${escapeHtml(siteI18n.localized(commission, "description"))}</td>
      <td>${escapeHtml(commission.memberCount)}</td>
      <td class="row-actions">
        <button type="button" class="small-button" data-edit-commission="${Number(commission.id)}">Modifier</button>
        <button type="button" class="small-button danger-button" data-delete-commission="${Number(commission.id)}">Supprimer</button>
      </td>
    </tr>`).join("") : '<tr><td colspan="4">Aucune commission enregistrée.</td></tr>';
  const options = commissions.map((commission) =>
    `<option value="${Number(commission.id)}">${escapeHtml(siteI18n.localized(commission, "name"))}</option>`
  ).join("");
  document.querySelector("#member-commission").innerHTML = `<option value="">Aucune</option>${options}`;
}

async function loadMembers() {
  const { members } = await api("/admin/members");
  state.members = members;
  document.querySelector("#members-table").innerHTML = members.length ? members.map((member) => `
    <tr>
      <td>${escapeHtml(`${member.firstName} ${member.lastName}`)}${member.userRole === "admin" || member.userRole === "superadmin" ? " · Administrateur" : ""}</td>
      <td>${escapeHtml(member.email || "Invitation en attente")}</td>
      <td>${escapeHtml(member.phone)}</td>
      <td>${escapeHtml(member.commissionName
        ? siteI18n.localized({
          name: member.commissionName,
          nameEn: member.commissionNameEn,
          nameWo: member.commissionNameWo
        }, "name")
        : "—")}</td>
      <td><span class="status-pill">${member.status === "active" ? "Actif" : "Inactif"}</span></td>
      <td class="row-actions">
        ${member.userRole === "admin" || member.userRole === "superadmin"
          ? state.isSuperadmin
            ? `<button type="button" class="small-button" data-edit-member="${Number(member.id)}">Modifier</button>
               <button type="button" class="small-button" data-toggle-member="${Number(member.id)}" data-next-status="${member.status === "active" ? "inactive" : "active"}">${member.status === "active" ? "Désactiver" : "Réactiver"}</button>`
            : '<span>Gestion réservée au superadmin</span>'
          : `<button type="button" class="small-button" data-edit-member="${Number(member.id)}">Modifier</button>
             <button type="button" class="small-button" data-toggle-member="${Number(member.id)}" data-next-status="${member.status === "active" ? "inactive" : "active"}">${member.status === "active" ? "Désactiver" : "Réactiver"}</button>
             ${member.email ? `<button type="button" class="small-button" data-reinvite-member="${Number(member.id)}">Nouvelle invitation</button>` : ""}`}
      </td>
    </tr>`).join("") : '<tr><td colspan="6">Aucun membre enregistré.</td></tr>';

  const activeOptions = members.filter((member) => member.status === "active").map((member) =>
    `<option value="${Number(member.id)}">${escapeHtml(`${member.firstName} ${member.lastName}`)}</option>`
  ).join("");
  document.querySelector("#due-member").innerHTML = `<option value="">Sélectionner un membre</option>${activeOptions}`;
}

async function loadAdministrators() {
  const data = await api("/admin/administrators");
  state.administrators = data.administrators;
  state.administratorCandidates = data.candidates;
  state.administratorLimits = data.limits;
  document.querySelector("#administrator-limits").textContent =
    `Administrateurs : ${data.limits.currentAdministrators} / ${data.limits.administrators} · Superadmins : ${data.limits.currentSuperadmins} / ${data.limits.superadmins}`;

  const roleOptions = (selectedRole) => [
    ["member", "Membre"],
    ["admin", "Administrateur"],
    ["superadmin", "Superadmin"]
  ].map(([value, label]) => {
    const superadminLimitReached = value === "superadmin"
      && selectedRole !== "superadmin"
      && data.limits.currentSuperadmins >= data.limits.superadmins;
    return `<option value="${value}"${selectedRole === value ? " selected" : ""}${superadminLimitReached ? " disabled" : ""}>${label}</option>`;
  }
  ).join("");

  document.querySelector("#administrators-table").innerHTML = data.administrators.length
    ? data.administrators.map((administrator) => `
      <tr>
        <td>${escapeHtml(administrator.email)}${administrator.isActive ? "" : " · Compte désactivé"}</td>
        <td>${administrator.memberId
          ? escapeHtml(`${administrator.firstName} ${administrator.lastName} · ${administrator.memberStatus}`)
          : `<div class="admin-form-grid">
              <label>Prénom<input maxlength="100" data-admin-profile-first="${Number(administrator.userId)}" aria-label="Prénom pour ${escapeHtml(administrator.email)}"></label>
              <label>Nom<input maxlength="100" data-admin-profile-last="${Number(administrator.userId)}" aria-label="Nom pour ${escapeHtml(administrator.email)}"></label>
              <label>Téléphone<input maxlength="40" data-admin-profile-phone="${Number(administrator.userId)}" aria-label="Téléphone pour ${escapeHtml(administrator.email)}"></label>
              <button type="button" class="small-button" data-link-admin-profile="${Number(administrator.userId)}">Associer une fiche membre</button>
            </div>`}</td>
        <td><select data-administrator-role="${Number(administrator.userId)}" aria-label="Rôle de ${escapeHtml(administrator.email)}"${Number(administrator.userId) === Number(state.currentUserId) ? " disabled" : ""}>
          ${roleOptions(administrator.role)}
        </select></td>
        <td><button type="button" class="small-button" data-save-administrator-role="${Number(administrator.userId)}"${Number(administrator.userId) === Number(state.currentUserId) ? " disabled" : ""}>Enregistrer</button></td>
      </tr>`).join("")
    : '<tr><td colspan="4">Aucun compte administrateur.</td></tr>';

  document.querySelector("#administrator-candidates-table").innerHTML = data.candidates.length
    ? data.candidates.map((candidate) => `
      <tr>
        <td>${escapeHtml(`${candidate.firstName} ${candidate.lastName}`)}</td>
        <td>${escapeHtml(candidate.email)}</td>
        <td><select data-candidate-role="${Number(candidate.userId)}" aria-label="Rôle à attribuer à ${escapeHtml(`${candidate.firstName} ${candidate.lastName}`)}">
          <option value="admin"${data.limits.currentAdministrators >= data.limits.administrators ? " disabled" : ""}>Administrateur</option>
          <option value="superadmin"${data.limits.currentSuperadmins >= data.limits.superadmins || data.limits.currentAdministrators >= data.limits.administrators ? " disabled" : ""}>Superadmin</option>
        </select></td>
        <td><button type="button" class="small-button" data-promote-member="${Number(candidate.userId)}"${data.limits.currentAdministrators >= data.limits.administrators ? " disabled" : ""}>Promouvoir</button></td>
      </tr>`).join("")
    : '<tr><td colspan="4">Aucun membre actif éligible.</td></tr>';
}

async function loadDues() {
  const { dues } = await api("/admin/dues");
  state.dues = dues;
  document.querySelector("#dues-table").innerHTML = dues.length ? dues.map((due) => `
    <tr>
      <td>${escapeHtml(`${due.firstName} ${due.lastName}`)}</td>
      <td>${escapeHtml(due.period)}</td>
      <td>${escapeHtml(xof(due.amountXof))}</td>
      <td>${escapeHtml(xof(due.paidXof))}</td>
      <td><span class="status-pill">${due.status === "paid" ? "Réglée" : due.status === "partial" ? "Partielle" : "À régler"}</span></td>
    </tr>`).join("") : '<tr><td colspan="5">Aucune cotisation enregistrée.</td></tr>';

  const dueOptions = dues.filter((due) => due.status !== "paid").map((due) => {
    const remaining = due.amountXof - due.paidXof;
    return `<option value="${Number(due.id)}">${escapeHtml(`${due.firstName} ${due.lastName} · ${due.period} · solde ${xof(remaining)}`)}</option>`;
  }).join("");
  document.querySelector("#payment-due").innerHTML = `<option value="">Sélectionner une cotisation</option>${dueOptions}`;
}

async function loadPayments() {
  const { payments } = await api("/admin/payments");
  const methods = { cash: "Espèces", bank_transfer: "Virement", mobile_money: "Paiement mobile" };
  document.querySelector("#payments-table").innerHTML = payments.length ? payments.map((payment) => `
    <tr>
      <td>${escapeHtml(`${payment.firstName} ${payment.lastName}`)}</td>
      <td>${escapeHtml(payment.period)}</td>
      <td>${escapeHtml(xof(payment.amountXof))}</td>
      <td>${escapeHtml(methods[payment.method] || payment.method)}</td>
      <td>${escapeHtml(formatDate(payment.paidAt, { dateStyle: "medium", timeStyle: "short" }))}</td>
      <td>${escapeHtml(payment.reference || "—")}</td>
    </tr>`).join("") : '<tr><td colspan="6">Aucun paiement enregistré.</td></tr>';
}

async function loadMessages() {
  const { messages } = await api("/admin/messages");
  document.querySelector("#messages-table").innerHTML = messages.length ? messages.map((message) => `
    <tr>
      <td>${escapeHtml(formatDate(message.createdAt, { dateStyle: "medium", timeStyle: "short" }))}</td>
      <td><strong>${escapeHtml(message.name)}</strong><br><a href="mailto:${encodeURIComponent(message.email)}">${escapeHtml(message.email)}</a>${message.phone ? `<br>${escapeHtml(message.phone)}` : ""}</td>
      <td><strong>${escapeHtml(message.subject)}</strong><p class="message-body">${escapeHtml(message.message)}</p></td>
      <td><span class="status-pill">${message.status === "new" ? "Nouveau" : message.status === "read" ? "Lu" : "Archivé"}</span></td>
      <td>${message.status === "archived" ? "—" : `<button type="button" class="small-button" data-message-id="${Number(message.id)}" data-message-status="${message.status === "new" ? "read" : "archived"}">${message.status === "new" ? "Marquer lu" : "Archiver"}</button>`}</td>
    </tr>`).join("") : '<tr><td colspan="5">Aucun message reçu.</td></tr>';
}

async function loadMembershipApplications() {
  const { applications } = await api("/admin/membership-applications");
  state.applications = applications;
  const statusLabels = {
    pending: "À examiner",
    reviewing: "En cours d’examen",
    approved: "Acceptée",
    rejected: "Refusée"
  };
  document.querySelector("#applications-table").innerHTML = applications.length ? applications.map((application) => `
    <tr>
      <td><strong>${escapeHtml(`${application.firstName} ${application.lastName}`)}</strong></td>
      <td>${escapeHtml(application.phone)}${application.email ? `<br><a href="mailto:${encodeURIComponent(application.email)}">${escapeHtml(application.email)}</a>` : ""}</td>
      <td>${escapeHtml(application.address || "—")}</td>
      <td class="message-body">${escapeHtml(application.motivation || "—")}</td>
      <td>${escapeHtml(formatDate(application.createdAt, { dateStyle: "medium", timeStyle: "short" }))}</td>
      <td><select class="application-status-select" data-application-status="${Number(application.id)}" aria-label="Statut de la demande de ${escapeHtml(`${application.firstName} ${application.lastName}`)}">
        ${Object.entries(statusLabels).map(([value, label]) => `<option value="${value}"${application.status === value ? " selected" : ""}>${label}</option>`).join("")}
      </select></td>
      <td><button type="button" class="small-button" data-update-application="${Number(application.id)}">Enregistrer</button></td>
    </tr>`).join("") : '<tr><td colspan="7">Aucune demande d’adhésion reçue.</td></tr>';
}

async function refreshAll() {
  await Promise.all([loadDashboard(), loadEvents(), loadArticles(), loadCommissions(), loadMembers(), loadDues(), loadPayments(), loadMessages(), loadMembershipApplications()]);
}

function switchPanel(button) {
  document.querySelectorAll("[data-admin-panel]").forEach((panel) => {
    panel.hidden = panel.id !== button.dataset.panelTarget;
  });
  document.querySelectorAll("[data-panel-target]").forEach((tab) => {
    const selected = tab === button;
    tab.classList.toggle("is-selected", selected);
    tab.setAttribute("aria-pressed", String(selected));
  });
  if (button.dataset.panelTarget === "messages-panel") loadMessages().catch((error) => showAdminMessage(error.message, true));
  if (button.dataset.panelTarget === "applications-panel") loadMembershipApplications().catch((error) => showAdminMessage(error.message, true));
  if (button.dataset.panelTarget === "administrators-panel" && state.isSuperadmin) {
    loadAdministrators().catch((error) => showAdminMessage(error.message, true));
  }
}

function resetEventForm() {
  eventForm.reset();
  setFormValue(eventForm, "id", "");
  document.querySelector("#event-submit").textContent = "Créer l’événement";
  document.querySelector("#event-cancel").hidden = true;
}

function resetNewsForm() {
  newsForm.reset();
  setFormValue(newsForm, "id", "");
  document.querySelector("#news-submit").textContent = "Créer l’actualité";
  document.querySelector("#news-cancel").hidden = true;
}

function resetCommissionForm() {
  commissionForm.reset();
  setFormValue(commissionForm, "id", "");
  document.querySelector("#commission-submit").textContent = "Ajouter une commission";
  document.querySelector("#commission-cancel").hidden = true;
}

eventForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(eventForm).entries());
  const id = values.id;
  delete values.id;
  try {
    await api(id ? `/events/${encodeURIComponent(id)}` : "/events", jsonOptions(id ? "PATCH" : "POST", values));
    resetEventForm();
    showAdminMessage(id ? "Événement mis à jour." : "Événement créé.");
    await Promise.all([loadEvents(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#event-cancel").addEventListener("click", resetEventForm);
newsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(newsForm).entries());
  const id = values.id;
  delete values.id;
  try {
    await api(id ? `/news/${encodeURIComponent(id)}` : "/news", jsonOptions(id ? "PATCH" : "POST", values));
    resetNewsForm();
    showAdminMessage(id ? "Actualité mise à jour." : "Actualité créée.");
    await loadArticles();
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#news-cancel").addEventListener("click", resetNewsForm);
document.querySelector("#news-table").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-news]");
  const deleteButton = event.target.closest("[data-delete-news]");
  if (editButton) {
    const article = state.articles.find((candidate) => String(candidate.id) === editButton.dataset.editNews);
    if (!article) return;
    setFormValue(newsForm, "id", article.id);
    setFormValue(newsForm, "title", article.title);
    setFormValue(newsForm, "category", article.category);
    setFormValue(newsForm, "excerpt", article.excerpt);
    setFormValue(newsForm, "content", article.content);
    setFormValue(newsForm, "titleEn", article.titleEn);
    setFormValue(newsForm, "titleWo", article.titleWo);
    setFormValue(newsForm, "categoryEn", article.categoryEn);
    setFormValue(newsForm, "categoryWo", article.categoryWo);
    setFormValue(newsForm, "excerptEn", article.excerptEn);
    setFormValue(newsForm, "excerptWo", article.excerptWo);
    setFormValue(newsForm, "contentEn", article.contentEn);
    setFormValue(newsForm, "contentWo", article.contentWo);
    setFormValue(newsForm, "status", article.status);
    document.querySelector("#news-submit").textContent = "Enregistrer les modifications";
    document.querySelector("#news-cancel").hidden = false;
    newsForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (deleteButton && window.confirm(siteI18n.t("Supprimer définitivement cette actualité ?"))) {
    try {
      await api(`/news/${encodeURIComponent(deleteButton.dataset.deleteNews)}`, { method: "DELETE" });
      showAdminMessage("Actualité supprimée.");
      await loadArticles();
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
});

document.querySelector("#events-table").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-event]");
  const deleteButton = event.target.closest("[data-delete-event]");
  if (editButton) {
    const item = state.events.find((candidate) => String(candidate.id) === editButton.dataset.editEvent);
    if (!item) return;
    setFormValue(eventForm, "id", item.id);
    setFormValue(eventForm, "title", item.title);
    setFormValue(eventForm, "description", item.description);
    setFormValue(eventForm, "titleEn", item.titleEn);
    setFormValue(eventForm, "titleWo", item.titleWo);
    setFormValue(eventForm, "descriptionEn", item.descriptionEn);
    setFormValue(eventForm, "descriptionWo", item.descriptionWo);
    setFormValue(eventForm, "location", item.location);
    setFormValue(eventForm, "startsAt", toLocalInput(item.startsAt));
    setFormValue(eventForm, "endsAt", toLocalInput(item.endsAt));
    setFormValue(eventForm, "status", item.status);
    document.querySelector("#event-submit").textContent = "Enregistrer les modifications";
    document.querySelector("#event-cancel").hidden = false;
    eventForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (deleteButton && window.confirm(siteI18n.t("Supprimer définitivement cet événement ?"))) {
    try {
      await api(`/events/${encodeURIComponent(deleteButton.dataset.deleteEvent)}`, { method: "DELETE" });
      showAdminMessage("Événement supprimé.");
      await Promise.all([loadEvents(), loadDashboard()]);
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
});

document.querySelector("#hosting-events-table").addEventListener("click", async (event) => {
  const drawButton = event.target.closest("[data-host-preview]");
  if (drawButton) await launchHostPreview(drawButton);
});

memberForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(memberForm).entries());
  const invitationStatus = document.querySelector("#invitation-status");
  const memberId = values.id;
  delete values.id;
  try {
    if (memberId) {
      await api(`/admin/members/${encodeURIComponent(memberId)}`, jsonOptions("PATCH", values));
      resetMemberForm();
      showAdminMessage("Fiche membre mise à jour.");
    } else {
      const result = await api("/admin/members", jsonOptions("POST", values));
      const inviteUrl = `${window.location.origin}/connexion.html#invite=${encodeURIComponent(result.invitationToken)}`;
      showStatus(invitationStatus, `${siteI18n.t(result.warning)} ${inviteUrl}`, false);
      resetMemberForm();
    }
    await Promise.all([loadMembers(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#member-cancel").addEventListener("click", resetMemberForm);
document.querySelector("#members-table").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-member]");
  const toggleButton = event.target.closest("[data-toggle-member]");
  const reinviteButton = event.target.closest("[data-reinvite-member]");
  if (editButton) {
    const member = state.members.find((item) => String(item.id) === editButton.dataset.editMember);
    if (!member) return;
    setFormValue(memberForm, "id", member.id);
    setFormValue(memberForm, "firstName", member.firstName);
    setFormValue(memberForm, "lastName", member.lastName);
    setFormValue(memberForm, "email", member.email);
    setFormValue(memberForm, "phone", member.phone);
    setFormValue(memberForm, "commissionId", member.commissionId);
    setFormValue(memberForm, "status", member.status);
    document.querySelector("#member-form-title").textContent = "Modifier la fiche membre";
    document.querySelector("#member-submit").textContent = "Enregistrer les modifications";
    document.querySelector("#member-status-field").hidden = false;
    document.querySelector("#member-cancel").hidden = false;
    memberForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (toggleButton) {
    const member = state.members.find((item) => String(item.id) === toggleButton.dataset.toggleMember);
    if (!member) return;
    try {
      await api(`/admin/members/${encodeURIComponent(member.id)}`, jsonOptions("PATCH", {
        firstName: member.firstName,
        lastName: member.lastName,
        email: member.email,
        phone: member.phone,
        commissionId: member.commissionId,
        status: toggleButton.dataset.nextStatus,
      }));
      showAdminMessage("Statut du membre mis à jour.");
      await Promise.all([loadMembers(), loadDashboard()]);
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
  if (reinviteButton) {
    try {
      const result = await api(`/admin/members/${encodeURIComponent(reinviteButton.dataset.reinviteMember)}/reinvite`, jsonOptions("POST", {}));
      const inviteUrl = `${window.location.origin}/connexion.html#invite=${encodeURIComponent(result.invitationToken)}`;
      const invitationStatus = document.querySelector("#invitation-status");
      showStatus(invitationStatus, `${siteI18n.t(result.warning)} ${inviteUrl}`, false);
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
});

commissionForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(commissionForm).entries());
  const id = values.id;
  delete values.id;
  try {
    await api(id ? `/admin/commissions/${encodeURIComponent(id)}` : "/admin/commissions", jsonOptions(id ? "PATCH" : "POST", values));
    resetCommissionForm();
    showAdminMessage(id ? "Commission modifiée." : "Commission ajoutée.");
    await Promise.all([loadCommissions(), loadMembers()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#administrators-table").addEventListener("click", async (event) => {
  const roleButton = event.target.closest("[data-save-administrator-role]");
  const profileButton = event.target.closest("[data-link-admin-profile]");
  if (roleButton) {
    const userId = roleButton.dataset.saveAdministratorRole;
    const role = document.querySelector(`[data-administrator-role="${userId}"]`).value;
    if (role === "member" && !window.confirm(siteI18n.t("Retirer les privilèges administrateur de ce compte ?"))) return;
    try {
      await api(`/admin/administrators/${encodeURIComponent(userId)}`, jsonOptions("PATCH", { role }));
      showAdminMessage("Rôle mis à jour.");
      await loadAdministrators();
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
  if (profileButton) {
    const userId = profileButton.dataset.linkAdminProfile;
    const value = (field) =>
      document.querySelector(`[data-admin-profile-${field}="${userId}"]`).value;
    try {
      await api(`/admin/administrators/${encodeURIComponent(userId)}/member-profile`, jsonOptions("POST", {
        firstName: value("first"),
        lastName: value("last"),
        phone: value("phone")
      }));
      showAdminMessage("Fiche membre associée au compte administrateur.");
      await Promise.all([loadAdministrators(), loadMembers()]);
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
});

document.querySelector("#administrator-candidates-table").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-promote-member]");
  if (!button) return;
  const userId = button.dataset.promoteMember;
  const role = document.querySelector(`[data-candidate-role="${userId}"]`).value;
  try {
    await api(`/admin/administrators/${encodeURIComponent(userId)}`, jsonOptions("PATCH", { role }));
    showAdminMessage(role === "superadmin" ? "Superadmin nommé." : "Administrateur nommé.");
    await Promise.all([loadAdministrators(), loadMembers()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#commission-cancel").addEventListener("click", resetCommissionForm);
document.querySelector("#commissions-table").addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit-commission]");
  const deleteButton = event.target.closest("[data-delete-commission]");
  if (editButton) {
    const commission = state.commissions.find((item) => String(item.id) === editButton.dataset.editCommission);
    if (!commission) return;
    setFormValue(commissionForm, "id", commission.id);
    setFormValue(commissionForm, "name", commission.name);
    setFormValue(commissionForm, "description", commission.description);
    setFormValue(commissionForm, "nameEn", commission.nameEn);
    setFormValue(commissionForm, "nameWo", commission.nameWo);
    setFormValue(commissionForm, "descriptionEn", commission.descriptionEn);
    setFormValue(commissionForm, "descriptionWo", commission.descriptionWo);
    document.querySelector("#commission-submit").textContent = "Enregistrer les modifications";
    document.querySelector("#commission-cancel").hidden = false;
    commissionForm.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  if (deleteButton && window.confirm(siteI18n.t("Supprimer cette commission ? Les membres conserveront leur compte mais n’auront plus d’affectation."))) {
    try {
      await api(`/admin/commissions/${encodeURIComponent(deleteButton.dataset.deleteCommission)}`, { method: "DELETE" });
      showAdminMessage("Commission supprimée.");
      await Promise.all([loadCommissions(), loadMembers()]);
    } catch (error) {
      showAdminMessage(error.message, true);
    }
  }
});

dueForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(dueForm).entries());
  try {
    await api("/admin/dues", jsonOptions("POST", values));
    dueForm.reset();
    showAdminMessage("Cotisation créée.");
    await Promise.all([loadDues(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

paymentForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const values = Object.fromEntries(new FormData(paymentForm).entries());
  try {
    await api("/admin/payments", jsonOptions("POST", values));
    paymentForm.reset();
    setFormValue(paymentForm, "paidAt", localNowInput());
    showAdminMessage("Paiement enregistré.");
    await Promise.all([loadDues(), loadPayments(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#messages-table").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-message-id]");
  if (!button) return;
  try {
    await api(`/admin/messages/${encodeURIComponent(button.dataset.messageId)}`, jsonOptions("PATCH", {
      status: button.dataset.messageStatus
    }));
    showAdminMessage("Statut du message mis à jour.");
    await Promise.all([loadMessages(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelector("#applications-table").addEventListener("click", async (event) => {
  const button = event.target.closest("[data-update-application]");
  if (!button) return;
  const row = button.closest("tr");
  const select = row.querySelector("[data-application-status]");
  try {
    await api(`/admin/membership-applications/${encodeURIComponent(button.dataset.updateApplication)}`, jsonOptions("PATCH", {
      status: select.value
    }));
    showAdminMessage("Statut de la demande mis à jour.");
    await Promise.all([loadMembershipApplications(), loadDashboard()]);
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

document.querySelectorAll("[data-panel-target]").forEach((button) => {
  button.addEventListener("click", () => switchPanel(button));
});

document.querySelector("#admin-logout").addEventListener("click", async () => {
  try {
    await api("/auth/logout", { method: "POST" });
    window.location.assign("connexion.html");
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});

async function initializeAdmin() {
  try {
    const { user } = await api("/auth/me");
    if (user.role !== "admin" && user.role !== "superadmin") {
      window.location.assign(user.role === "member" ? "membre.html" : "connexion.html");
      return;
    }
    state.currentUserId = Number(user.id);
    state.isSuperadmin = user.role === "superadmin";
    document.querySelector("#administrators-tab").hidden = !state.isSuperadmin;
    window.dispatchEvent(new CustomEvent("site-authenticated", { detail: { role: user.role } }));
    document.querySelector("#admin-email").textContent = user.email;
    await refreshAll();
    const requestedPanel = window.location.hash.slice(1);
    const requestedTab = [...document.querySelectorAll("[data-panel-target]")]
      .find((button) => button.dataset.panelTarget === requestedPanel);
    if (requestedTab) switchPanel(requestedTab);
    setFormValue(paymentForm, "paidAt", localNowInput());
  } catch (error) {
    if (error.message.includes("connecter")) {
      window.location.assign("connexion.html");
      return;
    }
    showAdminMessage(error.message, true);
  }
}

initializeAdmin();
window.addEventListener("site-language-change", async () => {
  const forms = [eventForm, newsForm, memberForm, commissionForm, dueForm, paymentForm];
  const savedValues = forms.map((form) => [...form.elements]
    .filter((element) => element.name)
    .map((element) => [element.name, element.value]));
  try {
    await refreshAll();
    forms.forEach((form, index) => {
      savedValues[index].forEach(([name, value]) => setFormValue(form, name, value));
    });
  } catch (error) {
    showAdminMessage(error.message, true);
  }
});
