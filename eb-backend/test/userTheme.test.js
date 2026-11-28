// What PATCH /api/user/theme accepts: a swatch's name or #rrggbb for the
// accent, the two panel and top bar choices, and null for the default.
const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const { themeFromBody } = require("../db/queries/User.queries");

const refused = (pattern) => (error) => {
  assert.ok(error instanceof ApiError, `not an ApiError: ${error}`);
  assert.equal(error.status, 400);
  assert.match(error.message, pattern);
  return true;
};

test("keeps the colour columns and drops the rest", () => {
  assert.deepEqual(
    themeFromBody({ userThemeAccent: "teal", userThemePanels: "tinted", userThemeTopBar: "accent", userEmail: "x" }),
    { userThemeAccent: "teal", userThemePanels: "tinted", userThemeTopBar: "accent" }
  );
  assert.deepEqual(themeFromBody({ userThemeAccent: "#8E24AA" }), { userThemeAccent: "#8E24AA" });
});

test("null puts a choice back to the default", () => {
  assert.deepEqual(
    themeFromBody({ userThemeAccent: null, userThemePanels: null, userThemeTopBar: null }),
    { userThemeAccent: null, userThemePanels: null, userThemeTopBar: null }
  );
});

test("refuses an unknown accent, a colour that isn't #rrggbb and unknown choices", () => {
  assert.throws(() => themeFromBody({ userThemeAccent: "magenta" }), refused(/swatch's name/));
  assert.throws(() => themeFromBody({ userThemeAccent: "#fff" }), refused(/#rrggbb/));
  assert.throws(() => themeFromBody({ userThemeAccent: "red; drop" }), refused(/#rrggbb/));
  assert.throws(() => themeFromBody({ userThemePanels: "loud" }), refused(/neutral, tinted/));
  assert.throws(() => themeFromBody({ userThemeTopBar: true }), refused(/grey, accent/));
});

test("refuses a body with no colour in it", () => {
  assert.throws(() => themeFromBody({}), refused(/Send userThemeAccent/));
  assert.throws(() => themeFromBody(null), refused(/Invalid request body/));
});
