"use strict";

const eventsList = document.querySelector("#published-events");
const eventsStatus = document.querySelector("#events-status");
const eventsEmpty = document.querySelector("#events-empty");
const eventsEmptyDescription = document.querySelector("#events-empty-description");
const eventsSearch = document.querySelector("#events-search");
const events = [];
let selectedEventFilter = "upcoming";

function eventDate(value) {
  const timestamp = String(value).replace(" ", "T");
  return new Date(timestamp.endsWith("Z") ? timestamp : `${timestamp}Z`);
}

function displayDate(value) {
  return new Intl.DateTimeFormat(siteI18n.locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Africa/Dakar"
  }).format(eventDate(value));
}

function renderEvent(event) {
  const article = document.createElement("article");
  article.className = "published-event";
  article.id = `event-${event.id}`;

  const dateBox = document.createElement("div");
  dateBox.className = "published-event-date";
  const dateText = document.createElement("strong");
  const date = eventDate(event.startsAt);
  dateText.textContent = new Intl.DateTimeFormat(siteI18n.locale, { day: "2-digit", timeZone: "Africa/Dakar" }).format(date);
  const monthText = document.createElement("span");
  monthText.textContent = new Intl.DateTimeFormat(siteI18n.locale, { month: "long", year: "numeric", timeZone: "Africa/Dakar" }).format(date);
  dateBox.append(dateText, monthText);

  const details = document.createElement("div");
  const title = document.createElement("h2");
  title.textContent = siteI18n.localized(event, "title");
  const time = document.createElement("p");
  time.textContent = displayDate(event.startsAt);
  const location = document.createElement("p");
  location.className = "published-event-location";
  location.textContent = event.location;
  const host = event.hostName ? document.createElement("p") : null;
  if (host) {
    host.className = "published-event-host";
    host.textContent = `${siteI18n.t("Accueil de la rencontre :")} ${event.hostName}`;
  }
  const description = document.createElement("p");
  description.textContent = siteI18n.localized(event, "description");
  details.append(title, time, location);
  if (host) details.append(host);
  details.append(description);
  article.append(dateBox, details);
  return article;
}

function renderEvents() {
  const now = Date.now();
  const search = eventsSearch.value.trim().toLocaleLowerCase(siteI18n.locale);
  const filtered = events.filter((event) => {
    const isPast = eventDate(event.startsAt).getTime() < now;
    const matchesTime = selectedEventFilter === "all" ||
      (selectedEventFilter === "past" ? isPast : !isPast);
    const text = `${siteI18n.localized(event, "title")} ${event.location} ${siteI18n.localized(event, "description")}`.toLocaleLowerCase(siteI18n.locale);
    return matchesTime && text.includes(search);
  }).sort((left, right) => selectedEventFilter === "past"
    ? eventDate(right.startsAt) - eventDate(left.startsAt)
    : eventDate(left.startsAt) - eventDate(right.startsAt));

  eventsList.replaceChildren(...filtered.map(renderEvent));
  eventsEmpty.hidden = filtered.length > 0;
  if (!events.length) {
    eventsEmptyDescription.textContent = siteI18n.t("Les événements publiés apparaîtront ici.");
  } else if (filtered.length) {
    eventsEmptyDescription.textContent = "";
  } else {
    eventsEmptyDescription.textContent = siteI18n.t("Aucun événement ne correspond à vos critères. Modifiez la recherche ou changez de filtre.");
  }
  eventsStatus.hidden = false;
  eventsStatus.className = "notice events-status";
  eventsStatus.textContent = events.length
    ? siteI18n.language === "en"
      ? `${filtered.length} of ${events.length} event${filtered.length === 1 ? "" : "s"} shown.`
      : siteI18n.language === "wo"
        ? `${filtered.length} xew ci ${events.length} ñu wone.`
        : `${filtered.length} événement${filtered.length > 1 ? "s" : ""} affiché${filtered.length > 1 ? "s" : ""} sur ${events.length}.`
    : siteI18n.t("Aucun événement publié pour le moment.");
}

async function loadEvents() {
  try {
    const response = await fetch("/api/events?scope=all", { headers: { Accept: "application/json" } });
    const result = await response.json();
    if (!response.ok) throw new Error(siteI18n.t(result.error || "Impossible de charger l’agenda."));
    events.push(...result.events);
    const requestedEventId = /^#event-(\d+)$/.exec(window.location.hash)?.[1];
    if (requestedEventId) {
      selectedEventFilter = "all";
      document.querySelectorAll("[data-event-filter]").forEach((button) => {
        const selected = button.dataset.eventFilter === "all";
        button.classList.toggle("is-selected", selected);
        button.setAttribute("aria-pressed", String(selected));
      });
    }
    renderEvents();
    if (requestedEventId) {
      window.requestAnimationFrame(() => {
        document.getElementById(`event-${requestedEventId}`)?.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    }
  } catch (error) {
    eventsStatus.hidden = false;
    eventsStatus.className = "form-status is-error events-status";
    eventsStatus.textContent = error instanceof Error
      ? `${siteI18n.t(error.message)} ${siteI18n.t("Réessayez plus tard.")}`
      : siteI18n.t("Impossible de charger l’agenda.");
  }
}

eventsSearch.addEventListener("input", renderEvents);
document.querySelectorAll("[data-event-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedEventFilter = button.dataset.eventFilter;
    document.querySelectorAll("[data-event-filter]").forEach((filterButton) => {
      const selected = filterButton === button;
      filterButton.classList.toggle("is-selected", selected);
      filterButton.setAttribute("aria-pressed", String(selected));
    });
    renderEvents();
  });
});
document.querySelector("#events-reset").addEventListener("click", () => {
  eventsSearch.value = "";
  selectedEventFilter = "all";
  document.querySelectorAll("[data-event-filter]").forEach((button) => {
    const selected = button.dataset.eventFilter === "all";
    button.classList.toggle("is-selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
  renderEvents();
});

loadEvents();
window.addEventListener("site-language-change", renderEvents);
