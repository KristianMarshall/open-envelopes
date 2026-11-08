const MAX_TAB_ID_LENGTH = 64;

/**
 * Returns the tab ID if it is a sane string, otherwise undefined.
 */
const validTabId = (value) =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= MAX_TAB_ID_LENGTH
    ? value
    : undefined;

/**
 * Identifies who made a request, for SSE echo-skipping only: the browser tab's
 * `x-tab-id` header when it is a sane string, otherwise the session ID. Tabs of
 * one browser share a session, so the session alone can't tell them apart.
 * The value is client-supplied and must never be trusted for anything else.
 */
const eventSource = (req, res, next) => {
  req.eventSourceID = validTabId(req.get("x-tab-id")) || req.sessionID;
  next();
};

module.exports = { eventSource, validTabId };
