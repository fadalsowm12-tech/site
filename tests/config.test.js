"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { validateDatabaseConfig } = require("../server/config");

const validDatabaseConfig = {
  name: "dahira_test",
  user: "dahira_app",
  password: "a-strong-local-password"
};

test("database configuration requires an explicit name, user, and password", () => {
  for (const field of ["name", "user", "password"]) {
    assert.throws(
      () => validateDatabaseConfig({ ...validDatabaseConfig, [field]: "" }, "development"),
      new RegExp(`DB_${field.toUpperCase()}`)
    );
  }
});

test("production database configuration rejects the root account", () => {
  assert.throws(
    () => validateDatabaseConfig({ ...validDatabaseConfig, user: "Root" }, "production"),
    /DB_USER ne peut pas être root/
  );
});

test("production accepts an explicitly configured application account", () => {
  assert.doesNotThrow(() => validateDatabaseConfig(validDatabaseConfig, "production"));
});
