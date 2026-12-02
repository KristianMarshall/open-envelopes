// GET /api/health: whether the backend works, for Docker's health check
// (docker-compose-localDb.yml and docker-compose-server.yml; plan:
// docs/features/health-checks.md). 200 once the database answers, 503 when it
// doesn't within 3 seconds. index.js mounts it before the session and the rate
// limiter, so a check every few seconds never makes a session or counts
// against anyone's limit. Public, and it says nothing about the budget.
const express = require("express");
const { querySql } = require("../db/db.js");

const TIMEOUT_MS = 3000;

/**
 * True when query() resolves within ms, false when it fails or takes longer.
 * @param {() => Promise<unknown>} query
 * @param {number} ms
 */
async function databaseAnswers(query, ms) {
  let timer;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([query().then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

const router = express.Router();

router.get("/api/health", async (req, res) => {
  const ok = await databaseAnswers(() => querySql("SELECT 1"), TIMEOUT_MS);
  res.status(ok ? 200 : 503).json({ ok });
});

module.exports = { router, databaseAnswers };
