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
    showMembershipStatus("Votre demande a bien été transmise au bureau pour examen.", false);
  }

  membershipForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    showMembershipStatus("Envoi de votre demande…", false);

    try {
      const response = await fetch(membershipForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(Object.fromEntries(new FormData(membershipForm).entries()))
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "La demande n’a pas pu être envoyée.");
      membershipForm.reset();
      showMembershipStatus(result.message, false);
    } catch (error) {
      showMembershipStatus(
        error instanceof Error ? `${error.message} Vérifiez votre connexion et réessayez.` : "La demande n’a pas pu être envoyée.",
        true
      );
    }
  });
}
