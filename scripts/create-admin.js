"use strict";

const readline = require("node:readline");
const bcrypt = require("bcryptjs");
const { pool } = require("../server/db");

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
    process.stdout.write("Mot de passe administrateur (12 caractères minimum) : ");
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
  const email = (process.argv[2] || await ask("E-mail administrateur : ")).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Adresse e-mail invalide.");
  }

  const password = await askPassword();
  if (password.length < 12) throw new Error("Le mot de passe doit contenir au moins 12 caractères.");

  const passwordHash = await bcrypt.hash(password, 12);
  await pool.execute(
    "INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')",
    [email, passwordHash]
  );
  console.log("Compte administrateur créé. Gardez ses identifiants en lieu sûr.");
}

main()
  .catch((error) => {
    console.error("Échec de création du compte administrateur:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
