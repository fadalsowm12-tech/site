"use strict";

const ADMIN_ACCOUNT_LIMIT = 20;
const SUPERADMIN_ACCOUNT_LIMIT = 3;

function roleHasAccess(actualRole, requiredRole) {
  if (actualRole === requiredRole) return true;
  if (actualRole === "admin") return requiredRole === "member";
  if (actualRole === "superadmin") return requiredRole === "admin" || requiredRole === "member";
  return false;
}

function roleChangeError(currentRole, targetRole, counts) {
  if (currentRole === targetRole) return null;
  const activeSuperadminCount = counts.activeSuperadminCount ?? counts.superadminCount;
  if (
    (targetRole === "admin" || targetRole === "superadmin")
    && currentRole === "member"
    && counts.adminCount >= ADMIN_ACCOUNT_LIMIT
  ) return "La limite de 20 comptes administrateur est atteinte.";
  if (
    targetRole === "superadmin"
    && currentRole !== "superadmin"
    && counts.superadminCount >= SUPERADMIN_ACCOUNT_LIMIT
  ) return "La limite de 3 superadmins est atteinte.";
  if (
    currentRole === "superadmin"
    && targetRole !== "superadmin"
    && counts.currentAccountIsActive !== false
    && activeSuperadminCount <= 1
  ) return "Il doit rester au moins un superadmin.";
  return null;
}

module.exports = {
  ADMIN_ACCOUNT_LIMIT,
  SUPERADMIN_ACCOUNT_LIMIT,
  roleChangeError,
  roleHasAccess
};
