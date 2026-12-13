"use strict";

const readline = require("node:readline");
const bcrypt = require("bcryptjs");
const { pool, withTransaction } = require("../server/db");
const { config, validateDatabaseConfig } = require("../server/config");
const { validateMembershipApplication } = require("../server/validation");
const { ADMIN_ACCOUNT_LIMIT, SUPERADMIN_ACCOUNT_LIMIT } = require("../server/admin-roles");

function ask(question) {
  const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => terminal.question(question, (answer) => {
    terminal.close();
    resolve(answer.trim());
  }));
}

function askPassword() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    return Promise.reject(new Error("Cette commande doit être exécutée dans un terminal interactif."));
  }

  return new Promise((resolve, reject) => {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdout.write("Mot de passe superadmin (12 caractères minimum) : ");
    let value = "";

    function finish(error) {
      process.stdin.removeListener("keypress", onKeypress);
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdout.write("\n");
      if (error) reject(error);
      else resolve(value);
    }

    function onKeypress(character, key) {
      if (key && key.ctrl && key.name === "c") {
        finish(new Error("Création annulée."));
        return;
      }
      if (key && key.name === "return") {
        finish();
        return;
      }
      if (key && key.name === "backspace") {
        value = value.slice(0, -1);
        return;
      }
      if (character && !key.ctrl && !key.meta) value += character;
    }

    process.stdin.on("keypress", onKeypress);
    process.stdin.resume();
  });
}

async function main() {
  validateDatabaseConfig(config.database, config.nodeEnv);
  const email = (process.argv[2] || await ask("E-mail du superadmin initial : ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Adresse e-mail invalide.");
  }

  const profile = validateMembershipApplication({
    firstName: await ask("Prénom : "),
    lastName: await ask("Nom : "),
    phone: await ask("Téléphone : ")
  });
  const password = await askPassword();
  if (password.length < 12) throw new Error("Le mot de passe doit contenir au moins 12 caractères.");

  const passwordHash = await bcrypt.hash(password, 12);
  await withTransaction(async (connection) => {
    const [roleState] = await connection.execute(
      "SELECT id FROM administrator_role_state WHERE id = 1 FOR UPDATE"
    );
    if (!roleState.length) throw new Error("La table des rôles n’est pas initialisée. Exécutez db:migrate.");
    const [[counts]] = await connection.query(
      `SELECT COUNT(*) AS administratorCount,
              SUM(role = 'superadmin') AS superadminCount
       FROM users WHERE role IN ('admin', 'superadmin')`
    );
    if (Number(counts.administratorCount) >= ADMIN_ACCOUNT_LIMIT) {
      throw new Error(`La limite de ${ADMIN_ACCOUNT_LIMIT} comptes administrateur est atteinte.`);
    }
    if (Number(counts.superadminCount || 0) >= SUPERADMIN_ACCOUNT_LIMIT) {
      throw new Error(`La limite de ${SUPERADMIN_ACCOUNT_LIMIT} superadmins est atteinte.`);
    }
    const [user] = await connection.execute(
      "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'superadmin')",
      [email, passwordHash]
    );
    await connection.execute(
      `INSERT INTO members
        (user_id, first_name, last_name, phone, status, joined_at)
       VALUES (?, ?, ?, ?, 'active', UTC_DATE())`,
      [user.insertId, profile.firstName, profile.lastName, profile.phone]
    );
  });
  console.log("Compte superadmin créé avec sa fiche membre. Gardez ses identifiants en lieu sûr.");
}

main()
  .catch((error) => {
    console.error("Échec de création du compte superadmin:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
