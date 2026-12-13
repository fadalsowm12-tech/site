"use strict";

let quickActionContext = "public";
const quickActions = [
  {
    title: "Demande d’adhésion",
    description: "Envoyer une demande au bureau pour rejoindre la communauté.",
    category: "public",
    icon: "♙",
    href: "adhesion.html",
    suggestedFor: ["public"]
  },
  {
    title: "Contacter le Dahira",
    description: "Poser une question ou demander des informations pour rejoindre la communauté.",
    category: "public",
    icon: "✉",
    href: "contact.html",
    suggestedFor: ["public"]
  },
  {
    title: "Activités & commissions",
    description: "Découvrir les activités et les commissions du Dahira.",
    category: "public",
    icon: "✦",
    href: "activites.html#commissions",
    suggestedFor: ["public"]
  },
  {
    title: "Actualités",
    description: "Lire les nouvelles publiées par le Dahira.",
    category: "public",
    icon: "▤",
    href: "actualites.html",
    suggestedFor: ["public"]
  },
  {
    title: "Agenda des événements",
    description: "Consulter les prochains rendez-vous et leurs lieux.",
    category: "public",
    icon: "◷",
    href: "agenda.html",
    suggestedFor: ["public"]
  },
  {
    title: "Galerie & souvenirs",
    description: "Retrouver les photos des événements et de la vie du Dahira.",
    category: "public",
    icon: "▧",
    href: "galerie.html",
    suggestedFor: ["public"]
  },
  {
    title: "Espace membre",
    description: "Se connecter pour consulter son profil et ses cotisations.",
    category: "public",
    icon: "⌂",
    href: "connexion.html",
    suggestedFor: ["public"]
  },
  {
    title: "Mon profil",
    description: "Voir mes informations et mon statut de membre.",
    category: "member",
    icon: "◉",
    href: "membre.html#contenu",
    suggestedFor: ["member"]
  },
  {
    title: "Ma commission",
    description: "Consulter ma commission de rattachement et sa description.",
    category: "member",
    icon: "▣",
    href: "membre.html#member-commissions",
    suggestedFor: ["member"]
  },
  {
    title: "Mes cotisations",
    description: "Suivre les montants dus, réglés et les échéances.",
    category: "member",
    icon: "₣",
    href: "membre.html#member-dues",
    suggestedFor: ["member"]
  },
  {
    title: "Événements à venir",
    description: "Retrouver les prochains événements publiés.",
    category: "member",
    icon: "◷",
    href: "membre.html#member-events",
    suggestedFor: ["member"]
  },
  {
    title: "Tableau de bord",
    description: "Voir les indicateurs et l’activité du Dahira.",
    category: "admin",
    icon: "▦",
    href: "admin.html#dashboard-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Gérer les membres",
    description: "Créer des fiches, gérer les comptes et les affectations.",
    category: "admin",
    icon: "♙",
    href: "admin.html#members-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Finances",
    description: "Gérer les cotisations et enregistrer les paiements reçus.",
    category: "admin",
    icon: "₣",
    href: "admin.html#dues-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Publications",
    description: "Rédiger, modifier et publier des actualités.",
    category: "admin",
    icon: "▤",
    href: "admin.html#news-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Gérer l’agenda",
    description: "Créer des événements et contrôler leur publication.",
    category: "admin",
    icon: "◷",
    href: "admin.html#events-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Commissions",
    description: "Gérer les commissions et consulter leurs effectifs.",
    category: "admin",
    icon: "▣",
    href: "admin.html#commissions-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Messages reçus",
    description: "Consulter les demandes envoyées depuis le formulaire de contact.",
    category: "admin",
    icon: "✉",
    href: "admin.html#messages-panel",
    suggestedFor: ["admin"]
  },
  {
    title: "Demandes d’adhésion",
    description: "Examiner et mettre à jour le statut des demandes reçues.",
    category: "admin",
    icon: "♙",
    href: "admin.html#applications-panel",
    suggestedFor: ["admin"]
  }
];

const quickActionOverlay = document.createElement("div");
quickActionOverlay.className = "quick-actions-overlay";
quickActionOverlay.hidden = true;
quickActionOverlay.innerHTML = `
  <section class="quick-actions-panel" id="quick-actions-panel" role="dialog" aria-modal="true" aria-labelledby="quick-actions-title">
    <header class="quick-actions-header">
      <div class="quick-actions-heading">
        <span class="quick-actions-menu-mark" aria-hidden="true">☰</span>
        <div>
          <h2 id="quick-actions-title">Actions rapides</h2>
          <p>Accès direct aux modules</p>
        </div>
      </div>
      <button class="quick-actions-close" type="button" aria-label="Fermer les actions rapides">×</button>
      <label class="quick-actions-search">
        <span aria-hidden="true">⌕</span>
        <span class="quick-actions-visually-hidden">Rechercher une action</span>
        <input type="search" id="quick-actions-search" placeholder="Rechercher (membre, commission, cotisation…)" autocomplete="off">
      </label>
      <nav class="quick-actions-filters" aria-label="Filtrer les actions">
        <button type="button" data-quick-filter="suggested" aria-pressed="true">Suggéré</button>
        <button type="button" data-quick-filter="admin" aria-pressed="false">Admin</button>
        <button type="button" data-quick-filter="member" aria-pressed="false">Membre</button>
        <button type="button" data-quick-filter="public" aria-pressed="false">Public</button>
        <button type="button" data-quick-filter="all" aria-pressed="false">Tout</button>
      </nav>
    </header>
    <div class="quick-actions-list" id="quick-actions-list" aria-live="polite"></div>
    <footer class="quick-actions-footer">
      <span>Dahira Massalikoul Jinane</span>
      <span>Appuyez sur <kbd>Échap</kbd> pour fermer</span>
    </footer>
  </section>`;

const quickActionToggle = document.createElement("button");
quickActionToggle.className = "quick-actions-toggle";
quickActionToggle.type = "button";
quickActionToggle.setAttribute("aria-expanded", "false");
quickActionToggle.setAttribute("aria-controls", "quick-actions-panel");
quickActionToggle.setAttribute("aria-label", "Ouvrir les actions rapides");
quickActionToggle.innerHTML = '<span class="quick-actions-toggle-label">Actions rapides</span><span class="quick-actions-toggle-icon" aria-hidden="true">+</span>';

document.body.append(quickActionOverlay, quickActionToggle);

const quickActionList = quickActionOverlay.querySelector("#quick-actions-list");
const quickActionSearch = quickActionOverlay.querySelector("#quick-actions-search");
const quickActionFilterButtons = [...quickActionOverlay.querySelectorAll("[data-quick-filter]")];
const quickActionClose = quickActionOverlay.querySelector(".quick-actions-close");
let activeQuickFilter = "suggested";
let previouslyFocusedElement = null;

function matchesQuickFilter(action) {
  const allowedCategories = quickActionContext === "admin-member"
    ? ["admin", "member"]
    : [quickActionContext];
  if (!allowedCategories.includes(action.category)) return false;
  if (activeQuickFilter === "all") return true;
  if (activeQuickFilter === "suggested") {
    return action.suggestedFor.some((category) => allowedCategories.includes(category));
  }
  return action.category === activeQuickFilter;
}

function renderQuickActions() {
  const searchTerm = quickActionSearch.value.trim().toLocaleLowerCase(siteI18n.locale);
  const visibleActions = quickActions.filter((action) => {
    const matchesSearch = `${siteI18n.t(action.title)} ${siteI18n.t(action.description)}`
      .toLocaleLowerCase(siteI18n.locale)
      .includes(searchTerm);
    return matchesQuickFilter(action) && matchesSearch;
  });

  quickActionList.replaceChildren();
  if (!visibleActions.length) {
    const empty = document.createElement("p");
    empty.className = "quick-actions-empty";
    empty.textContent = "Aucune action ne correspond à votre recherche.";
    quickActionList.append(empty);
    return;
  }

  visibleActions.forEach((action) => {
    const link = document.createElement("a");
    link.className = "quick-action-item";
    link.href = action.href;
    link.dataset.category = action.category;

    const icon = document.createElement("span");
    icon.className = "quick-action-icon";
    icon.dataset.category = action.category;
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = action.icon;

    const copy = document.createElement("span");
    copy.className = "quick-action-copy";

    const heading = document.createElement("span");
    heading.className = "quick-action-title";
    const title = document.createElement("strong");
    title.textContent = action.title;
    const badge = document.createElement("span");
    badge.className = "quick-action-badge";
    badge.dataset.category = action.category;
    badge.textContent = action.category === "admin"
      ? "ADMIN"
      : action.category === "member" ? "MEMBRE" : "PUBLIC";
    heading.append(title, badge);

    const description = document.createElement("span");
    description.className = "quick-action-description";
    description.textContent = action.description;
    copy.append(heading, description);

    const arrow = document.createElement("span");
    arrow.className = "quick-action-arrow";
    arrow.setAttribute("aria-hidden", "true");
    arrow.textContent = "›";
    link.append(icon, copy, arrow);
    quickActionList.append(link);
  });
}

function setQuickActionFilter(filter) {
  const availableFilters = quickActionContext === "admin-member" ? ["admin", "member"] : [quickActionContext];
  if (filter !== "suggested" && !availableFilters.includes(filter)) return;
  activeQuickFilter = filter;
  quickActionFilterButtons.forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.quickFilter === filter));
  });
  renderQuickActions();
}

function updateQuickActionContext(context) {
  if (context !== "member" && context !== "admin" && context !== "superadmin") return;
  quickActionContext = context === "member" ? "member" : "admin-member";
  activeQuickFilter = "suggested";
  quickActionFilterButtons.forEach((button) => {
    const filter = button.dataset.quickFilter;
    const available = quickActionContext === "admin-member"
      ? ["suggested", "admin", "member"]
      : ["suggested", "member"];
    button.hidden = !available.includes(filter);
    button.setAttribute("aria-pressed", String(filter === activeQuickFilter));
  });
  renderQuickActions();
}

quickActionFilterButtons.forEach((button) => {
  button.hidden = button.dataset.quickFilter !== "suggested" &&
    button.dataset.quickFilter !== quickActionContext;
});

window.addEventListener("site-authenticated", (event) => {
  const role = event.detail && event.detail.role;
  if (role === "member" || role === "admin" || role === "superadmin") updateQuickActionContext(role);
});

function openQuickActions() {
  previouslyFocusedElement = document.activeElement;
  quickActionOverlay.hidden = false;
  quickActionToggle.setAttribute("aria-expanded", "true");
  quickActionToggle.setAttribute("aria-label", "Fermer les actions rapides");
  quickActionToggle.querySelector(".quick-actions-toggle-label").textContent = "Fermer";
  quickActionToggle.querySelector(".quick-actions-toggle-icon").textContent = "×";
  document.body.classList.add("quick-actions-open");
  quickActionSearch.value = "";
  setQuickActionFilter("suggested");
  quickActionSearch.focus();
}

function closeQuickActions() {
  quickActionOverlay.hidden = true;
  quickActionToggle.setAttribute("aria-expanded", "false");
  quickActionToggle.setAttribute("aria-label", "Ouvrir les actions rapides");
  quickActionToggle.querySelector(".quick-actions-toggle-label").textContent = "Actions rapides";
  quickActionToggle.querySelector(".quick-actions-toggle-icon").textContent = "+";
  document.body.classList.remove("quick-actions-open");
  if (previouslyFocusedElement instanceof HTMLElement) previouslyFocusedElement.focus();
}

quickActionToggle.addEventListener("click", () => {
  if (quickActionOverlay.hidden) openQuickActions();
  else closeQuickActions();
});

quickActionClose.addEventListener("click", closeQuickActions);
quickActionOverlay.addEventListener("click", (event) => {
  if (event.target === quickActionOverlay) closeQuickActions();
});
quickActionSearch.addEventListener("input", renderQuickActions);
quickActionFilterButtons.forEach((button) => {
  button.addEventListener("click", () => setQuickActionFilter(button.dataset.quickFilter));
});

quickActionList.addEventListener("click", (event) => {
  const link = event.target.closest("a[href]");
  if (!link) return;
  const destination = new URL(link.href, window.location.href);
  if (destination.pathname === window.location.pathname && destination.hash) {
    event.preventDefault();
    closeQuickActions();
    const targetId = decodeURIComponent(destination.hash.slice(1));
    const panelTab = document.querySelector(`[data-panel-target="${targetId}"]`);
    if (panelTab) panelTab.click();
    document.getElementById(targetId)?.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  closeQuickActions();
});

window.addEventListener("keydown", (event) => {
  if (quickActionOverlay.hidden) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeQuickActions();
    return;
  }
  if (event.key !== "Tab") return;
  const focusableElements = [...quickActionOverlay.querySelectorAll(
    'button:not([disabled]), input:not([disabled]), a[href]'
  )];
  if (!focusableElements.length) return;
  const first = focusableElements[0];
  const last = focusableElements[focusableElements.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});

renderQuickActions();
window.addEventListener("site-language-change", renderQuickActions);
