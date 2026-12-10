"use strict";

const session = require("express-session");
const { pool } = require("./db");

class MySQLSessionStore extends session.Store {
  get(sessionId, callback) {
    pool.execute(
      "SELECT data, expires FROM sessions WHERE session_id = ? AND expires > ?",
      [sessionId, Date.now()]
    ).then(([rows]) => {
      if (!rows.length) {
        callback(null, null);
        return;
      }
      callback(null, JSON.parse(rows[0].data));
    }).catch(callback);
  }

  set(sessionId, value, callback) {
    const cookieExpiry = value.cookie && value.cookie.expires
      ? new Date(value.cookie.expires).getTime()
      : Date.now() + (value.cookie && value.cookie.maxAge ? value.cookie.maxAge : 8 * 60 * 60 * 1000);
    pool.execute(
      `INSERT INTO sessions (session_id, expires, data) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE expires = VALUES(expires), data = VALUES(data)`,
      [sessionId, cookieExpiry, JSON.stringify(value)]
    ).then(() => callback && callback(null)).catch((error) => callback && callback(error));
  }

  destroy(sessionId, callback) {
    pool.execute("DELETE FROM sessions WHERE session_id = ?", [sessionId])
      .then(() => callback && callback(null))
      .catch((error) => callback && callback(error));
  }

  touch(sessionId, value, callback) {
    const cookieExpiry = value.cookie && value.cookie.expires
      ? new Date(value.cookie.expires).getTime()
      : Date.now() + (value.cookie && value.cookie.maxAge ? value.cookie.maxAge : 8 * 60 * 60 * 1000);
    pool.execute(
      "UPDATE sessions SET expires = ? WHERE session_id = ?",
      [cookieExpiry, sessionId]
    ).then(() => callback && callback(null)).catch((error) => callback && callback(error));
  }
}

module.exports = { MySQLSessionStore };
