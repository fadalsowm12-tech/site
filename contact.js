"use strict";

const contactForm = document.querySelector("#contact-form");
const contactStatus = document.querySelector("#contact-status");

if (contactForm && contactStatus) {
  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    contactStatus.hidden = false;
    contactStatus.classList.remove("is-error");
    contactStatus.textContent = "Envoi du message…";

    const values = Object.fromEntries(new FormData(contactForm).entries());
    try {
      const response = await fetch(contactForm.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(values)
      });
      const isJson = response.headers.get("content-type")?.includes("application/json");
      const result = isJson ? await response.json() : {};
      if (!response.ok) {
        throw new Error(result.error || `Le service de contact est indisponible (erreur ${response.status}).`);
      }
      if (!isJson) throw new Error("Le service de contact a renvoyé une réponse inattendue.");
      contactForm.reset();
      contactStatus.textContent = result.message;
    } catch (error) {
      contactStatus.classList.add("is-error");
      contactStatus.textContent = error instanceof Error
        ? `${error.message} Vérifiez votre connexion et réessayez.`
        : "Le message n’a pas pu être envoyé. Vérifiez votre connexion et réessayez.";
    }
  });
}
