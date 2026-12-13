"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { roleChangeError, roleHasAccess } = require("../server/admin-roles");

test("administrator roles inherit member and admin access without escalating ordinary admins", () => {
  assert.equal(roleHasAccess("member", "member"), true);
  assert.equal(roleHasAccess("member", "admin"), false);
  assert.equal(roleHasAccess("admin", "member"), true);
  assert.equal(roleHasAccess("admin", "admin"), true);
  assert.equal(roleHasAccess("admin", "superadmin"), false);
  assert.equal(roleHasAccess("superadmin", "member"), true);
  assert.equal(roleHasAccess("superadmin", "admin"), true);
});

test("promotion respects the total administrator and superadmin limits", () => {
  assert.match(
    roleChangeError("member", "admin", { adminCount: 20, superadminCount: 1 }),
    /limite de 20/
  );
  assert.match(
    roleChangeError("admin", "superadmin", { adminCount: 20, superadminCount: 3 }),
    /limite de 3/
  );
  assert.equal(roleChangeError("admin", "superadmin", { adminCount: 20, superadminCount: 2 }), null);
});

test("a role change cannot remove the last superadmin", () => {
  assert.match(
    roleChangeError("superadmin", "admin", { adminCount: 1, superadminCount: 1 }),
    /au moins un superadmin/
  );
  assert.equal(
    roleChangeError("superadmin", "admin", { adminCount: 3, superadminCount: 2 }),
    null
  );
  assert.match(
    roleChangeError("superadmin", "admin", {
      adminCount: 3, superadminCount: 2, activeSuperadminCount: 1, currentAccountIsActive: true
    }),
    /au moins un superadmin/
  );
  assert.equal(
    roleChangeError("superadmin", "admin", {
      adminCount: 3, superadminCount: 2, activeSuperadminCount: 1, currentAccountIsActive: false
    }),
    null
  );
});
