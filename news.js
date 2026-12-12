"use strict";

const newsGrid = document.querySelector("#news-grid");
const newsStatus = document.querySelector("#news-status");
const newsEmpty = document.querySelector("#news-empty");
const newsEmptyDescription = document.querySelector("#news-empty-description");
const newsCategories = document.querySelector("#news-categories");
const newsSearch = document.querySelector("#news-search");
const newsSort = document.querySelector("#news-sort");
const articles = [];
let selectedCategory = "";
let selectedView = "grid";

function articleDate(article) {
  const value = String(article.publishedAt || "");
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatArticleDate(article) {
  const date = articleDate(article);
  return date
    ? `${siteI18n.t("Publié le")} ${new Intl.DateTimeFormat(siteI18n.locale, { dateStyle: "long", timeZone: "Africa/Dakar" }).format(date)}`
    : "";
}

function renderArticle(article) {
  const card = document.createElement("article");
  card.className = "news-card";

  const art = document.createElement("div");
  art.className = "news-art";
  art.setAttribute("aria-hidden", "true");
  art.textContent = "✦";

  const copy = document.createElement("div");
  copy.className = "news-copy";

  const category = document.createElement("span");
  category.className = "news-category";
  category.textContent = siteI18n.localized(article, "category");

  const title = document.createElement("h2");
  title.textContent = siteI18n.localized(article, "title");

  const publishedAt = document.createElement("p");
  publishedAt.className = "news-date";
  publishedAt.textContent = formatArticleDate(article);

  const excerpt = document.createElement("p");
  excerpt.textContent = siteI18n.localized(article, "excerpt");

  const details = document.createElement("details");
  details.className = "news-details";
  const summary = document.createElement("summary");
  summary.textContent = siteI18n.t("Lire la suite");
  const content = document.createElement("p");
  content.className = "news-article-body";
  content.textContent = siteI18n.localized(article, "content");
  details.append(summary, content);
  copy.append(category, title, publishedAt, excerpt, details);
  card.append(art, copy);
  return card;
}

function renderCategories() {
  const categories = [...new Set(articles.map((article) => article.category.trim()).filter(Boolean))]
    .sort((left, right) => {
      const leftArticle = articles.find((article) => article.category === left);
      const rightArticle = articles.find((article) => article.category === right);
      return siteI18n.localized(leftArticle, "category").localeCompare(
        siteI18n.localized(rightArticle, "category"),
        siteI18n.locale
      );
    });
  const options = ["", ...categories];
  newsCategories.replaceChildren(...options.map((category) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "news-category-chip";
    button.dataset.category = category;
    button.classList.toggle("is-selected", category === selectedCategory);
    button.setAttribute("aria-pressed", String(category === selectedCategory));
    const article = articles.find((item) => item.category === category);
    button.textContent = category
      ? siteI18n.localized(article, "category")
      : siteI18n.t("Toutes les catégories");
    button.addEventListener("click", () => {
      selectedCategory = category;
      render();
    });
    return button;
  }));
}

function render() {
  const search = newsSearch.value.trim().toLocaleLowerCase(siteI18n.locale);
  const filtered = articles.filter((article) => {
    const matchesCategory = !selectedCategory || article.category === selectedCategory;
    const text = ["title", "category", "excerpt", "content"]
      .map((field) => siteI18n.localized(article, field))
      .join(" ")
      .toLocaleLowerCase(siteI18n.locale);
    return matchesCategory && text.includes(search);
  });
  filtered.sort((left, right) => {
    const difference = (articleDate(right)?.getTime() || 0) - (articleDate(left)?.getTime() || 0);
    return newsSort.value === "oldest" ? -difference : difference;
  });

  newsGrid.classList.toggle("is-list", selectedView === "list");
  newsGrid.replaceChildren(...filtered.map(renderArticle));
  newsEmpty.hidden = filtered.length > 0;
  newsCategories.querySelectorAll("button").forEach((button) => {
    const active = button.dataset.category === selectedCategory;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  });

  if (!articles.length) {
    newsEmptyDescription.textContent = siteI18n.t("Les actualités publiées par l’administration apparaîtront ici.");
  } else if (filtered.length) {
    newsEmptyDescription.textContent = "";
  } else {
    newsEmptyDescription.textContent = siteI18n.t("Aucun article ne correspond à votre recherche. Modifiez ou réinitialisez vos critères.");
  }
  newsStatus.hidden = false;
  newsStatus.className = "notice news-status";
  newsStatus.textContent = articles.length
    ? siteI18n.language === "en"
      ? `${filtered.length} of ${articles.length} news item${filtered.length === 1 ? "" : "s"} shown.`
      : siteI18n.language === "wo"
        ? `${filtered.length} xibaar ci ${articles.length} ñu wone.`
        : `${filtered.length} actualité${filtered.length > 1 ? "s" : ""} affichée${filtered.length > 1 ? "s" : ""} sur ${articles.length}.`
    : siteI18n.t("Aucune actualité publiée pour le moment.");
}

async function loadNews() {
  try {
    const response = await fetch("/api/news", { headers: { Accept: "application/json" } });
    const result = await response.json();
    if (!response.ok) throw new Error(siteI18n.t(result.error || "Impossible de charger les actualités."));
    articles.push(...result.articles);
    renderCategories();
    render();
  } catch (error) {
    newsStatus.hidden = false;
    newsStatus.className = "form-status is-error news-status";
    newsStatus.textContent = error instanceof Error     ? siteI18n.t(error.message) : siteI18n.t("Impossible de charger les actualités.");
  }
}

newsSearch.addEventListener("input", render);
newsSort.addEventListener("change", render);
document.querySelectorAll("[data-news-view]").forEach((button) => {
  button.addEventListener("click", () => {
    selectedView = button.dataset.newsView;
    document.querySelectorAll("[data-news-view]").forEach((viewButton) => {
      const selected = viewButton === button;
      viewButton.classList.toggle("is-selected", selected);
      viewButton.setAttribute("aria-pressed", String(selected));
    });
    render();
  });
});
document.querySelector("#news-reset").addEventListener("click", () => {
  newsSearch.value = "";
  selectedCategory = "";
  newsSort.value = "recent";
  renderCategories();
  render();
});

loadNews();
window.addEventListener("site-language-change", () => {
  renderCategories();
  render();
});
