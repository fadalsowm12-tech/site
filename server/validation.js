"use strict";

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "ValidationError";
  }
}

function text(value, label, maxLength, required) {
  if (typeof value !== "string") {
    if (!required && (value === undefined || value === null)) return "";
    throw new ValidationError(`${label} est invalide.`);
  }

  const result = value.trim();
  if ((required && result.length === 0) || result.length > maxLength) {
    throw new ValidationError(`${label} est obligatoire et ne doit pas dépasser ${maxLength} caractères.`);
  }
  return result;
}

function positiveId(value, label) {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) throw new ValidationError(`${label} est invalide.`);
  return id;
}

function optionalId(value, label) {
  if (value === undefined || value === null || value === "") return null;
  return positiveId(value, label);
}

function positiveInteger(value, label) {
  if (typeof value === "string" && !/^\d+$/.test(value)) {
    throw new ValidationError(`${label} doit être un nombre entier positif.`);
  }
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 1 || result > 1000000000) {
    throw new ValidationError(`${label} doit être un nombre entier positif.`);
  }
  return result;
}

function localDateTime(value, label, required) {
  if (value === undefined || value === null || value === "") {
    if (!required) return null;
    throw new ValidationError(`${label} est obligatoire.`);
  }
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?$/.test(value)) {
    throw new ValidationError(`${label} doit être une date et une heure valides.`);
  }

  const normalized = value.length === 16 ? `${value}:00` : value;
  const [datePart, timePart] = normalized.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute, second] = timePart.split(":").map(Number);
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    throw new ValidationError(`${label} doit être une date et une heure valides.`);
  }
  return `${datePart} ${timePart}`;
}

function validateEvent(input) {
  const title = text(input.title, "Le titre", 180, true);
  const description = text(input.description, "La description", 5000, false);
  const titleEn = text(input.titleEn, "Le titre en anglais", 180, false);
  const titleWo = text(input.titleWo, "Le titre en wolof", 180, false);
  const descriptionEn = text(input.descriptionEn, "La description en anglais", 5000, false);
  const descriptionWo = text(input.descriptionWo, "La description en wolof", 5000, false);
  const location = text(input.location, "Le lieu", 250, true);
  const startsAt = localDateTime(input.startsAt, "La date de début", true);
  const endsAt = localDateTime(input.endsAt, "La date de fin", false);
  const status = input.status || "draft";
  if (!["draft", "published"].includes(status)) {
    throw new ValidationError("Le statut de l’événement est invalide.");
  }
  if (endsAt && endsAt < startsAt) {
    throw new ValidationError("La date de fin doit être postérieure à la date de début.");
  }
  return { title, description, titleEn, titleWo, descriptionEn, descriptionWo, location, startsAt, endsAt, status };
}

function validateNewsArticle(input) {
  const title = text(input.title, "Le titre", 180, true);
  const category = text(input.category, "La catégorie", 120, true);
  const excerpt = text(input.excerpt, "Le résumé", 500, true);
  const content = text(input.content, "Le contenu", 15000, true);
  const titleEn = text(input.titleEn, "Le titre en anglais", 180, false);
  const titleWo = text(input.titleWo, "Le titre en wolof", 180, false);
  const categoryEn = text(input.categoryEn, "La catégorie en anglais", 120, false);
  const categoryWo = text(input.categoryWo, "La catégorie en wolof", 120, false);
  const excerptEn = text(input.excerptEn, "Le résumé en anglais", 500, false);
  const excerptWo = text(input.excerptWo, "Le résumé en wolof", 500, false);
  const contentEn = text(input.contentEn, "Le contenu en anglais", 15000, false);
  const contentWo = text(input.contentWo, "Le contenu en wolof", 15000, false);
  const status = input.status || "draft";
  if (!["draft", "published"].includes(status)) {
    throw new ValidationError("Le statut de l’actualité est invalide.");
  }
  return {
    title, category, excerpt, content, titleEn, titleWo, categoryEn, categoryWo,
    excerptEn, excerptWo, contentEn, contentWo, status
  };
}

function validateContact(input) {
  const name = text(input.name, "Le nom", 120, true);
  const email = text(input.email, "L’adresse e-mail", 254, true).toLowerCase();
  const phone = text(input.phone, "Le téléphone", 40, false);
  const subject = text(input.subject, "Le sujet", 160, true);
  const message = text(input.message, "Le message", 5000, true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError("L’adresse e-mail est invalide.");
  }
  if (message.length < 10) throw new ValidationError("Le message doit contenir au moins 10 caractères.");
  return { name, email, phone, subject, message };
}

function validateMembershipApplication(input) {
  const firstName = text(input.firstName, "Le prénom", 100, true);
  const lastName = text(input.lastName, "Le nom", 100, true);
  const phone = text(input.phone, "Le téléphone", 40, true);
  const email = text(input.email, "L’adresse e-mail", 254, false).toLowerCase();
  const address = text(input.address, "L’adresse ou le quartier", 250, false);
  const motivation = text(input.motivation, "La motivation", 2000, false);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError("L’adresse e-mail est invalide.");
  }
  return { firstName, lastName, phone, email: email || null, address, motivation };
}

function validateMembershipApplicationStatus(input) {
  const status = input.status;
  if (!["pending", "reviewing", "approved", "rejected"].includes(status)) {
    throw new ValidationError("Le statut de la demande est invalide.");
  }
  return status;
}

function validateMember(input) {
  const firstName = text(input.firstName, "Le prénom", 100, true);
  const lastName = text(input.lastName, "Le nom", 100, true);
  const email = text(input.email, "L’adresse e-mail", 254, true).toLowerCase();
  const phone = text(input.phone, "Le téléphone", 40, true);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ValidationError("L’adresse e-mail est invalide.");
  }
  return { firstName, lastName, email, phone, commissionId: optionalId(input.commissionId, "La commission") };
}

function validateCommission(input) {
  const name = text(input.name, "Le nom de la commission", 120, true);
  const description = text(input.description, "La description", 1000, false);
  const nameEn = text(input.nameEn, "Le nom en anglais", 120, false);
  const nameWo = text(input.nameWo, "Le nom en wolof", 120, false);
  const descriptionEn = text(input.descriptionEn, "La description en anglais", 1000, false);
  const descriptionWo = text(input.descriptionWo, "La description en wolof", 1000, false);
  return { name, description, nameEn, nameWo, descriptionEn, descriptionWo };
}

function validateDue(input) {
  const memberId = positiveId(input.memberId, "Le membre");
  const period = text(input.period, "La période", 7, true);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
    throw new ValidationError("La période doit être au format AAAA-MM.");
  }
  const amountXof = positiveInteger(input.amountXof, "Le montant en XOF");
  const dueDate = input.dueDate;
  if (typeof dueDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    throw new ValidationError("La date d’échéance est invalide.");
  }
  const [year, month, day] = dueDate.split("-").map(Number);
  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (checkDate.getUTCFullYear() !== year || checkDate.getUTCMonth() !== month - 1 || checkDate.getUTCDate() !== day) {
    throw new ValidationError("La date d’échéance est invalide.");
  }
  return { memberId, period, amountXof, dueDate };
}

function validatePayment(input) {
  const dueId = positiveId(input.dueId, "La cotisation");
  const amountXof = positiveInteger(input.amountXof, "Le montant payé en XOF");
  const method = input.method;
  if (!["cash", "bank_transfer", "mobile_money"].includes(method)) {
    throw new ValidationError("Le mode de paiement est invalide.");
  }
  const reference = text(input.reference, "La référence", 150, false);
  const paidAt = localDateTime(input.paidAt, "La date du paiement", true);
  return { dueId, amountXof, method, reference, paidAt };
}

module.exports = {
  ValidationError,
  positiveId,
  validateCommission,
  validateContact,
  validateDue,
  validateEvent,
  validateMembershipApplication,
  validateMembershipApplicationStatus,
  validateMember,
  validateNewsArticle,
  validatePayment
};
