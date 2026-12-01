// GET /api/restore-status: where a restore from the app is
// (Services/restore.service.js), { state: "idle" | "restoring" | "restored" |
// "failed" }. Public, since a restore replaces the sessions too: the page
// that started one polls it until the backend is back. It says nothing else;
// a failure's details are in GET /api/backups (signed in). index.js mounts it
// before the session, like the health check.
const express = require("express");
const { restoreStatus } = require("../Services/restore.service");

const router = express.Router();

router.get("/api/restore-status", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json(restoreStatus());
});

module.exports = { router };
