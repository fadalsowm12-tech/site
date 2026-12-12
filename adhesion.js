"use strict";

const membershipForm = document.querySelector("#membership-form");
const membershipStatus = document.querySelector("#membership-status");

function showMembershipStatus(message, isError) {
  membershipStatus.hidden = false;
  membershipStatus.textContent = message;
  membershipStatus.classList.toggle("is-error", isError);
}

if (membershipForm && membershipStatus) {
  if (new URLSearchParams(window.location.search).has("envoyee")) {
    showMembershipStatus(siteI18n.t("La demande a bien été transmise au bureau pour examen."), false);
  }

  membershipForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMembershipStatus(siteI18n.t("Envoi de votre demande…"), false);

    try {
      const response = await fetch(membershipForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(Object.fromEntries(new FormData(membershipForm).entries()))
      });
      const result = await response.json();
      if (!response.ok) throw new Error(siteI18n.t(result.error || "La demande n’a pas pu être envoyée."));
      membershipForm.reset();
      showMembershipStatus(siteI18n.t(result.message), false);
    } catch (error) {
      showMembershipStatus(
        error instanceof Error
          ? `${siteI18n.t(error.message)} ${siteI18n.t("Vérifiez votre connexion et réessayez.")}`
          : siteI18n.t("La demande n’a pas pu être envoyée."),
        true
      );
    }
  });
}
