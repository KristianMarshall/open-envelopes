// Errors on the hosted households, for their admin page (docs/code/usage.md,
// "Errors"): what the server itself couldn't do, and the assistant's failed
// replies. Only where USAGE_ANALYTICS is set, and never an error's message,
// which can hold what is in the budget.
const path = require("path");
const { appErrorTable, limitHitTable, pageVisitTable } = require("../db/queries");

const ROOT = path.join(__dirname, "..") + path.sep;
const DAY = 24 * 60 * 60 * 1000;

/** Where in our own code an error came from, the innermost first */
const placeOf = (error) =>
  String(error?.stack ?? "")
    .split("\n")
    .filter((line) => /^\s+at /.test(line) && line.includes(ROOT) && !line.includes("node_modules"))
    .slice(0, 3)
    .map((line) => line.slice(line.indexOf(ROOT) + ROOT.length).replace(/\)$/, ""))
    .join(" < ");

/** A database or network error's code, else its name, with the status an AI provider answered */
const typeOf = (error) => {
  // The AI SDK's error for a call that failed on each try holds the last one
  const cause = error?.lastError ?? error;
  const name = typeof cause?.code === "string" ? cause.code : cause?.name;
  return cause?.statusCode ? `${name} ${cause.statusCode}` : name;
};

/**
 * Counts an error. `kind` is "server" or "assistant", `page` what was asked of
 * the server, such as "PATCH /transaction/:id" (the route, never the address).
 */
function reportError(kind, page, error, req) {
  if (!process.env.USAGE_ANALYTICS) return;
  const parts = { type: typeOf(error), place: placeOf(error), version: req.get("x-app-version") };
  appErrorTable
    .addError({ kind, page: page.slice(0, 60), ...appErrorTable.cleanError(parts) })
    .catch((failure) => console.error("Counting an error failed:", failure));
}

/** Deletes the errors, limits and page visits older than the Privacy page says, now and every day */
function forgetDaily() {
  if (!process.env.USAGE_ANALYTICS) return;
  const forget = () =>
    Promise.all([
      appErrorTable.forgetOldErrors(),
      limitHitTable.forgetOldLimits(),
      pageVisitTable.forgetOldVisits(),
    ]).catch((error) => console.error("Forgetting old errors, limits and visits failed:", error));
  forget();
  setInterval(forget, DAY).unref();
}

module.exports = { reportError, forgetDaily };
