"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ValidationError,
  validateCommission,
  validateContact,
  validateDue,
  validateEvent,
  validateMembershipApplication,
  validateMembershipApplicationStatus,
  validateMember,
  validateNewsArticle,
  validatePayment
} = require("../server/validation");

test("event validation accepts complete data and normalizes local datetime", () => {
  const event = validateEvent({
    title: "  Rencontre  ",
    description: "Étude communautaire",
    titleEn: "  Gathering ",
    descriptionWo: " Njàng mi ci mbooloo ",
    location: "Touba",
    startsAt: "2026-12-10T18:30",
    endsAt: "2026-12-10T20:00",
    status: "published"
  });
  assert.equal(event.title, "Rencontre");
  assert.equal(event.titleEn, "Gathering");
  assert.equal(event.descriptionWo, "Njàng mi ci mbooloo");
  assert.equal(event.titleWo, "");
  assert.equal(event.startsAt, "2026-12-10 18:30:00");
  assert.equal(event.status, "published");
});

test("event validation rejects impossible dates and reversed ranges", () => {
  assert.throws(() => validateEvent({
    title: "Rencontre", location: "Touba", startsAt: "2026-02-30T18:30"
  }), ValidationError);
  assert.throws(() => validateEvent({
    title: "Rencontre", location: "Touba",
    startsAt: "2026-12-10T20:00", endsAt: "2026-12-10T18:00"
  }), /date de fin/);
});

test("translated editorial fields are optional, trimmed, and length-limited", () => {
  const event = validateEvent({
    title: "Rencontre",
    location: "Touba",
    startsAt: "2026-12-10T18:30",
    titleWo: "  Daje  "
  });
  assert.equal(event.titleWo, "Daje");
  assert.equal(event.titleEn, "");
  assert.throws(() => validateEvent({
    title: "Rencontre",
    location: "Touba",
    startsAt: "2026-12-10T18:30",
    titleEn: "x".repeat(181)
  }), /anglais/);
});

test("news validation normalizes article content and rejects invalid publication status", () => {
  assert.deepEqual(validateNewsArticle({
    title: "  Assemblée générale ",
    category: " Vie associative ",
    excerpt: " Résumé de l’annonce ",
    content: "Détails de l’assemblée générale.",
    titleEn: " General meeting ",
    categoryWo: "Mbooloo",
    excerptEn: "Meeting details",
    contentWo: "Xibaaru daje bi",
    status: "published"
  }), {
    title: "Assemblée générale",
    category: "Vie associative",
    excerpt: "Résumé de l’annonce",
    content: "Détails de l’assemblée générale.",
    titleEn: "General meeting",
    titleWo: "",
    categoryEn: "",
    categoryWo: "Mbooloo",
    excerptEn: "Meeting details",
    excerptWo: "",
    contentEn: "",
    contentWo: "Xibaaru daje bi",
    status: "published"
  });
  assert.throws(() => validateNewsArticle({
    title: "Annonce", category: "Vie", excerpt: "Résumé", content: "Détails", status: "scheduled"
  }), /statut de l’actualité/);
});

test("contact validation trims fields and normalizes the email address", () => {
  const contact = validateContact({
    name: "  Awa  ", email: " AWA@example.com ", phone: "",
    subject: "Question", message: "Bonjour, je souhaite un renseignement."
  });
  assert.equal(contact.name, "Awa");
  assert.equal(contact.email, "awa@example.com");
  assert.equal(contact.phone, "");
});

test("contact validation rejects malformed email and short message", () => {
  assert.throws(() => validateContact({
    name: "Awa", email: "pas-une-adresse", subject: "Question", message: "Bonjour, assez long."
  }), /adresse e-mail/);
  assert.throws(() => validateContact({
    name: "Awa", email: "awa@example.com", subject: "Question", message: "court"
  }), /au moins 10/);
});

test("membership application validation accepts optional details and normalizes email", () => {
  assert.deepEqual(validateMembershipApplication({
    firstName: "  Awa ",
    lastName: "Ndiaye",
    phone: "+221 77 000 00 00",
    email: " AWA@example.com ",
    address: " Touba ",
    motivation: ""
  }), {
    firstName: "Awa",
    lastName: "Ndiaye",
    phone: "+221 77 000 00 00",
    email: "awa@example.com",
    address: "Touba",
    motivation: ""
  });
  assert.equal(validateMembershipApplication({
    firstName: "Awa", lastName: "Ndiaye", phone: "+221 77 000 00 00"
  }).email, null);
});

test("membership application validation rejects missing required fields and malformed email", () => {
  assert.throws(() => validateMembershipApplication({
    firstName: "Awa", lastName: "Ndiaye", phone: ""
  }), /téléphone/);
  assert.throws(() => validateMembershipApplication({
    firstName: "Awa", lastName: "Ndiaye", phone: "+221 77 000 00 00", email: "incorrect"
  }), /adresse e-mail/);
});

test("membership application status only accepts review decisions", () => {
  assert.equal(validateMembershipApplicationStatus({ status: "approved" }), "approved");
  assert.throws(() => validateMembershipApplicationStatus({ status: "deleted" }), /statut de la demande/);
});

test("member and commission validation normalize input", () => {
  assert.deepEqual(validateCommission({ name: "  Jeunesse ", description: "" }), {
    name: "Jeunesse", description: "", nameEn: "", nameWo: "", descriptionEn: "", descriptionWo: ""
  });
  assert.deepEqual(validateCommission({
    name: " Jeunesse ", description: " Études ",
    nameEn: " Youth ", descriptionWo: " Njàng "
  }), {
    name: "Jeunesse",
    description: "Études",
    nameEn: "Youth",
    nameWo: "",
    descriptionEn: "",
    descriptionWo: "Njàng"
  });
  const member = validateMember({
    firstName: "Awa", lastName: "Ndiaye", email: "AWA@example.com", phone: "+221 77 000 00 00", commissionId: "2"
  });
  assert.equal(member.email, "awa@example.com");
  assert.equal(member.commissionId, 2);
});

test("dues validation requires a real month and integer XOF amount", () => {
  assert.deepEqual(validateDue({
    memberId: "3", period: "2026-12", amountXof: "5000", dueDate: "2026-12-31"
  }), { memberId: 3, period: "2026-12", amountXof: 5000, dueDate: "2026-12-31" });
  assert.throws(() => validateDue({
    memberId: 3, period: "2026-13", amountXof: 5000, dueDate: "2026-12-31"
  }), /période/);
  assert.throws(() => validateDue({
    memberId: 3, period: "2026-12", amountXof: 10.5, dueDate: "2026-12-31"
  }), /nombre entier/);
  assert.throws(() => validateDue({
    memberId: 3, period: "2026-12", amountXof: "0x20", dueDate: "2026-12-31"
  }), /nombre entier/);
});

test("payment validation allows supported manual methods only", () => {
  assert.equal(validatePayment({
    dueId: "5", amountXof: "2500", method: "mobile_money",
    reference: "REF-1", paidAt: "2026-12-10T12:15"
  }).paidAt, "2026-12-10 12:15:00");
  assert.throws(() => validatePayment({
    dueId: 5, amountXof: 2500, method: "card", paidAt: "2026-12-10T12:15"
  }), /mode de paiement/);
});
