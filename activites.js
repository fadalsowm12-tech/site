"use strict";

const commissionList = document.querySelector("#public-commissions");
const commissionStatus = document.querySelector("#commissions-status");

function showCommissionMessage(message, isError) {
  commissionStatus.hidden = false;
  commissionStatus.classList.toggle("is-error", isError);
  commissionStatus.textContent = message;
}

function renderCommission(commission, index) {
  const article = document.createElement("article");
  article.className = "public-commission-card";

  const number = document.createElement("span");
  number.className = "activity-number";
  number.textContent = `${siteI18n.t("COMMISSION")} ${String(index + 1).padStart(2, "0")}`;

  const title = document.createElement("h3");
  title.textContent = siteI18n.localized(commission, "name");

  const description = document.createElement("p");
  description.textContent = siteI18n.localized(commission, "description") ||
    siteI18n.t("Les informations sur cette commission seront communiquées prochainement.");
  article.append(number, title, description);
  return article;
}

async function loadCommissions() {
  try {
    const response = await fetch("/api/commissions", { headers: { Accept: "application/json" } });
    const result = await response.json();
    if (!response.ok) throw new Error(siteI18n.t(result.error || "Impossible de charger les commissions."));
    if (!result.commissions.length) {
      showCommissionMessage(siteI18n.t("Les commissions seront présentées ici dès qu’elles auront été ajoutées par l’administration."), false);
      return;
    }
    commissionStatus.hidden = true;
    commissionList.replaceChildren(...result.commissions.map(renderCommission));
  } catch (error) {
    showCommissionMessage(error.message, true);
  }
}

loadCommissions();
window.addEventListener("site-language-change", loadCommissions);
