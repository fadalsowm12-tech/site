"use strict";

const eventCard = document.querySelector("#home-next-event");
const eventStatus = document.querySelector("#home-event-status");

function formatEventDate(value) {
  const date = new Date(`${value.replace(" ", "T")}Z`);
  return {
    day: new Intl.DateTimeFormat("fr-FR", { day: "2-digit", timeZone: "Africa/Dakar" }).format(date),
    month: new Intl.DateTimeFormat("fr-FR", { month: "short", timeZone: "Africa/Dakar" }).format(date),
    time: new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dakar" }).format(date)
  };
}

if (eventCard) {
  fetch("/api/events", { headers: { Accept: "application/json" } })
    .then(async (response) => {
      if (!response.ok) throw new Error("L’agenda n’a pas pu être chargé.");
      return response.json();
    })
    .then(({ events }) => {
      if (!events.length) {
        document.querySelector("#home-event-title").textContent = "Aucun événement publié";
        document.querySelector("#home-event-description").textContent = "Les prochains rendez-vous apparaîtront ici après leur publication.";
        document.querySelector("#home-event-location").textContent = "Dahira Massalikoul Jinane";
        return;
      }

      const nextEvent = events[0];
      const date = formatEventDate(nextEvent.startsAt);
      document.querySelector("#home-event-day").textContent = date.day;
      document.querySelector("#home-event-month").textContent = date.month;
      document.querySelector("#home-event-title").textContent = nextEvent.title;
      document.querySelector("#home-event-location").textContent = nextEvent.location;
      document.querySelector("#home-event-description").textContent =
        `${date.time}${nextEvent.description ? ` · ${nextEvent.description}` : ""}`;
      eventCard.setAttribute("aria-label", `${nextEvent.title}, ${date.day} ${date.month}, ${nextEvent.location}`);
    })
    .catch((error) => {
      document.querySelector("#home-event-title").textContent = "Agenda temporairement indisponible";
      document.querySelector("#home-event-description").textContent = "Consultez la page de l’agenda ou réessayez plus tard.";
      if (eventStatus) {
        eventStatus.hidden = false;
        eventStatus.textContent = error.message;
      }
    });
}
