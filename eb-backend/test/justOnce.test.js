const test = require("node:test");
const assert = require("node:assert/strict");
const { endJustOnce, notJustOnce } = require("../Middleware/justOnce");

const requestUntil = (until) => {
  const req = { session: { device: until === undefined ? undefined : { until } }, loggedOut: false };
  req.logout = (done) => {
    req.loggedOut = true;
    done();
  };
  return req;
};
const run = (middleware, req) => {
  let called = 0;
  middleware(req, {}, () => called++);
  return called;
};

test("a session that is just for once is signed out when its time is over, and not before", () => {
  for (const [until, loggedOut] of [[Date.now() - 1, true], [Date.now() + 60_000, false], [null, false], [undefined, false]]) {
    const req = requestUntil(until);
    assert.equal(run(endJustOnce, req), 1);
    assert.equal(req.loggedOut, loggedOut, String(until));
  }
});

test("it can't do what would outlast it; other sessions can", () => {
  assert.throws(() => run(notJustOnce, requestUntil(Date.now() + 60_000)), { status: 403 });
  assert.equal(run(notJustOnce, requestUntil(null)), 1);
  assert.equal(run(notJustOnce, requestUntil(undefined)), 1);
});
