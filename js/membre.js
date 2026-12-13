"use strict";

const memberStatus = document.querySelector("#member-status");
const memberDues = document.querySelector("#member-dues");
const memberEvents = document.querySelector("#member-events");
const memberNotifications = document.querySelector("#member-notifications");
const memberPhotoFile = document.querySelector("#member-photo-file");
const memberCoverFile = document.querySelector("#member-cover-file");
const memberDirectory = document.querySelector("#member-directory");
const MAX_MEMBER_IMAGE_BYTES = 5 * 1024 * 1024;
let currentMember = null;
let directoryMembers = [];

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

function initials(member) {
  return `${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toLocaleUpperCase(siteI18n.locale);
}

function createMemberAvatar(member, sizeClass) {
  const avatar = document.createElement("div");
  avatar.className = `member-avatar${sizeClass ? ` ${sizeClass}` : ""}`;
  avatar.setAttribute("aria-hidden", "true");
  const fallback = document.createElement("span");
  fallback.textContent = initials(member);
  avatar.append(fallback);
  if (member.hasPhoto) {
    const image = document.createElement("img");
    image.alt = "";
    image.src = `/api/member/members/${encodeURIComponent(member.id)}/photo`;
    image.addEventListener("error", () => image.remove(), { once: true });
    avatar.append(image);
  }
  return avatar;
}

function renderMemberDirectory(members) {
  directoryMembers = members;
  memberDirectory.replaceChildren();
  if (!members.length) {
    memberDirectory.textContent = siteI18n.t("Aucun membre actif pour le moment.");
    return;
  }
  members.forEach((member) => {
    const card = document.createElement("article");
    card.className = "member-directory-card";
    const cover = document.createElement("div");
    cover.className = "member-directory-cover";
    if (member.hasCover) {
      const coverImage = document.createElement("img");
      coverImage.alt = "";
      coverImage.src = `/api/member/members/${encodeURIComponent(member.id)}/cover`;
      coverImage.addEventListener("error", () => coverImage.remove(), { once: true });
      cover.append(coverImage);
    }
    const profile = document.createElement("div");
    profile.className = "member-directory-profile";
    profile.append(createMemberAvatar(member, ""));
    const name = document.createElement("h3");
    name.textContent = `${member.firstName} ${member.lastName}`;
    profile.append(name);
    cover.setAttribute("aria-hidden", "true");
    card.append(cover, profile);
    memberDirectory.append(card);
  });
}

function setMemberPhoto(member) {
  const avatar = document.querySelector("#member-avatar");
  const freshMember = { ...member, id: member.id || member.memberId };
  avatar.replaceWith(createMemberAvatar(freshMember, "member-avatar-large"));
  document.querySelector("#member-photo-remove").hidden = !member.hasPhoto;
}

function setMemberCover(member) {
  const coverImage = document.querySelector("#member-cover-image");
  coverImage.hidden = !member.hasCover;
  coverImage.removeAttribute("src");
  if (member.hasCover) {
    coverImage.src = `/api/member/members/${encodeURIComponent(member.memberId)}/cover?v=${Date.now()}`;
  }
  document.querySelector("#member-cover-remove").hidden = !member.hasCover;
}

const memberCommissions = document.querySelector("#member-commissions");

async function loadMember() {
  try {
    const { user } = await memberApi("/api/auth/me");
    if (!["member", "admin", "superadmin"].includes(user.role)) {
      window.location.assign("connexion.html");
      return;
    }
    document.querySelector("#admin-space-link").hidden = user.role === "member";
    window.dispatchEvent(new CustomEvent("site-authenticated", { detail: { role: user.role } }));
    document.querySelector("#member-email").textContent = user.email;
    const [{ member, dues }, { events }, { commissions }, { notifications }, { members }] = await Promise.all([
      memberApi("/api/member/summary"),
      memberApi("/api/events"),
      memberApi("/api/member/commissions"),
      memberApi("/api/member/notifications"),
      memberApi("/api/member/directory")
    ]);
    currentMember = member;
    document.querySelector("#member-name").textContent = `${member.firstName} ${member.lastName}`;
    document.querySelector("#member-phone").textContent = member.phone || "—";
    document.querySelector("#member-state").textContent = siteI18n.t(member.status === "active" ? "Actif" : "Inactif");
    setMemberPhoto(member);
    setMemberCover(member);
    renderMemberDues(dues);
    renderMemberCommissions(commissions);
    renderMemberNotifications(notifications);
    renderMemberDirectory(members);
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

async function uploadMemberImage(imageKind, file) {
  if (!file) return;
  if (file.size > MAX_MEMBER_IMAGE_BYTES) {
    memberStatus.hidden = false;
    memberStatus.classList.add("is-error");
    memberStatus.textContent = siteI18n.t("La photo ne doit pas dépasser 5 Mo.");
    return;
  }
  try {
    await memberApi(`/api/member/profile/${imageKind}`, {
      method: "POST",
      headers: { "Content-Type": "application/octet-stream" },
      body: await file.arrayBuffer()
    });
    const hasKey = imageKind === "photo" ? "hasPhoto" : "hasCover";
    currentMember[hasKey] = true;
    if (imageKind === "photo") setMemberPhoto(currentMember);
    else setMemberCover(currentMember);
    directoryMembers = directoryMembers.map((member) =>
      Number(member.id) === Number(currentMember.memberId)
        ? { ...member, [hasKey]: true }
        : member
    );
    renderMemberDirectory(directoryMembers);
    memberStatus.hidden = false;
    memberStatus.classList.remove("is-error");
    memberStatus.textContent = siteI18n.t(
      imageKind === "photo" ? "Photo de profil mise à jour." : "Photo de couverture mise à jour."
    );
  } catch (error) {
    memberStatus.hidden = false;
    memberStatus.classList.add("is-error");
    memberStatus.textContent = siteI18n.t(error.message);
  }
}

async function removeMemberImage(imageKind) {
  const key = imageKind === "photo" ? "hasPhoto" : "hasCover";
  const removeButton = document.querySelector(
    imageKind === "photo" ? "#member-photo-remove" : "#member-cover-remove"
  );
  removeButton.disabled = true;
  try {
    await memberApi(`/api/member/profile/${imageKind}`, { method: "DELETE" });
    currentMember[key] = false;
    if (imageKind === "photo") setMemberPhoto(currentMember);
    else setMemberCover(currentMember);
    directoryMembers = directoryMembers.map((member) =>
      Number(member.id) === Number(currentMember.memberId)
        ? { ...member, [key]: false }
        : member
    );
    renderMemberDirectory(directoryMembers);
    memberStatus.hidden = false;
    memberStatus.classList.remove("is-error");
    memberStatus.textContent = siteI18n.t(
      imageKind === "photo" ? "Photo de profil supprimée." : "Photo de couverture supprimée."
    );
  } catch (error) {
    memberStatus.hidden = false;
    memberStatus.classList.add("is-error");
    memberStatus.textContent = siteI18n.t(error.message);
  } finally {
    removeButton.disabled = false;
  }
}

memberPhotoFile.addEventListener("change", async () => {
  const [file] = memberPhotoFile.files;
  await uploadMemberImage("photo", file);
  memberPhotoFile.value = "";
});

memberCoverFile.addEventListener("change", async () => {
  const [file] = memberCoverFile.files;
  await uploadMemberImage("cover", file);
  memberCoverFile.value = "";
});

document.querySelector("#member-photo-remove").addEventListener("click", () => removeMemberImage("photo"));
document.querySelector("#member-cover-remove").addEventListener("click", () => removeMemberImage("cover"));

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
