const { test } = require("node:test");
const assert = require("node:assert/strict");
const { DateTime } = require("luxon");
const { visitFromBody } = require("../db/queries/PageVisit.queries");

const today = DateTime.now().toISODate();

test("a visit is a page's name and the user's date, and nothing else", () => {
  for (const page of ["Dashboard", "Envelope Transfer", "Settings > Net Worth"])
    assert.deepEqual(visitFromBody({ page, today, amount: 5 }), { page, today });
});

test("an address, typed text or another day is refused", () => {
  const refused = (body, pattern) => assert.throws(() => visitFromBody(body), pattern);
  for (const page of ["/connect/abc", "/", "", " ", "Rent 1200", "a@b.ca", "x".repeat(61), 5, null])
    refused({ page, today }, /page must be a page's name/);
  refused({ today }, /page is required/);
  refused({ page: "Dashboard" }, /today is required/);
  refused({ page: "Dashboard", today: "2020-01-01" }, /today's local date/);
});
