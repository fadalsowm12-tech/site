"use strict";

const eventCard = document.querySelector("#home-next-event");
const eventStatus = document.querySelector("#home-event-status");
const eventHost = document.querySelector("#home-event-host");
let upcomingEvents = [];

function formatEventDate(value) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return {
    day: new Intl.DateTimeFormat(siteI18n.locale, { day: "2-digit", timeZone: "Africa/Dakar" }).format(date),
    month: new Intl.DateTimeFormat(siteI18n.locale, { month: "short", timeZone: "Africa/Dakar" }).format(date),
    time: new Intl.DateTimeFormat(siteI18n.locale, { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dakar" }).format(date)
  };
}

function renderHomeEvent() {
  if (!eventCard) return;
  if (!upcomingEvents.length) {
    document.querySelector("#home-event-title").textContent = siteI18n.t("Aucun événement publié");
    document.querySelector("#home-event-description").textContent =
      siteI18n.t("Les prochains rendez-vous apparaîtront ici après leur publication.");
    document.querySelector("#home-event-location").textContent = "Dahira Massalikoul Jinane";
    eventHost.hidden = true;
    return;
  }

  const nextEvent = upcomingEvents[0];
  const date = formatEventDate(nextEvent.startsAt);
  const title = siteI18n.localized(nextEvent, "title");
  const description = siteI18n.localized(nextEvent, "description");
  document.querySelector("#home-event-day").textContent = date.day;
  document.querySelector("#home-event-month").textContent = date.month;
  document.querySelector("#home-event-title").textContent = title;
  document.querySelector("#home-event-location").textContent = nextEvent.location;
  document.querySelector("#home-event-description").textContent =
    `${date.time}${description ? ` · ${description}` : ""}`;
  eventHost.hidden = !nextEvent.hostName;
  eventHost.textContent = nextEvent.hostName
    ? `${siteI18n.t("Accueil de la rencontre :")} ${nextEvent.hostName}`
    : "";
  eventCard.setAttribute("aria-label", `${title}, ${date.day} ${date.month}, ${nextEvent.location}`);
}

if (eventCard) {
  fetch("/api/events", { headers: { Accept: "application/json" } })
    .then(async (response) => {
      if (!response.ok) throw new Error(siteI18n.t("L’agenda n’a pas pu être chargé."));
      return response.json();
    })
    .then(({ events }) => {
      upcomingEvents = events;
      renderHomeEvent();
    })
    .catch((error) => {
      document.querySelector("#home-event-title").textContent = siteI18n.t("Agenda temporairement indisponible");
      document.querySelector("#home-event-description").textContent =
        siteI18n.t("Consultez la page de l’agenda ou réessayez plus tard.");
      if (eventStatus) {
        eventStatus.hidden = false;
        eventStatus.textContent = siteI18n.t(error.message);
      }
    });
  window.addEventListener("site-language-change", renderHomeEvent);
}
