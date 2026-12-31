const test = require("node:test");
const assert = require("node:assert/strict");
const service = require("../Services/deviceSignIn.service");
const { deviceFrom } = require("../utils/deviceName");
const { compareConnections } = require("../utils/sameConnection");

const phone = { label: "Chrome on Android", kind: "phone" };
const person = { userID: 1, passkeyID: 2, justOnce: false };
const start = () => service.startRequest(phone, "203.0.113.5");
const wrongFor = (code) => (code === "000000" ? "111111" : "000000");

test("the code signs the asking device in, once", () => {
  const { id } = start();
  assert.throws(() => service.finishRequest(id, "123456"), { status: 400, message: /other device first/ });
  const code = service.approveRequest(id, person);
  assert.match(code, /^\d{6}$/);
  const signedIn = service.finishRequest(id, ` ${code.slice(0, 3)} ${code.slice(3)}`);
  assert.equal(signedIn.userID, 1);
  assert.equal(signedIn.passkeyID, 2);
  assert.equal(signedIn.device.label, "Chrome on Android");
  assert.equal(signedIn.device.until, null);
  assert.equal(service.findRequest(id).deviceID, signedIn.device.id);
  assert.throws(() => service.finishRequest(id, code), { status: 410 });
});

test("the third wrong code ends the request, and the right one no longer works", () => {
  const { id } = start();
  const code = service.approveRequest(id, person);
  assert.throws(() => service.finishRequest(id, wrongFor(code)), { status: 400 });
  assert.throws(() => service.finishRequest(id, undefined), { status: 400 });
  assert.throws(() => service.finishRequest(id, wrongFor(code)), { status: 410 });
  assert.throws(() => service.finishRequest(id, code), { status: 404 });
});

test("a refused request can't be approved or finished, also after the code was shown", () => {
  const { id } = start();
  const code = service.approveRequest(id, person);
  service.refuseRequest(id);
  assert.throws(() => service.finishRequest(id, code), { status: 410, message: /stopped/ });
  assert.throws(() => service.approveRequest(id, person), { status: 410 });
});

test("a request is approved once", () => {
  const { id } = start();
  service.approveRequest(id, person);
  assert.throws(() => service.approveRequest(id, { ...person, userID: 9 }), { status: 410 });
});

test("the request and the code expire", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const unanswered = start();
  t.mock.timers.tick(service.REQUEST_MS);
  assert.throws(() => service.approveRequest(unanswered.id, person), { status: 404 });

  const { id } = start();
  const code = service.approveRequest(id, person);
  t.mock.timers.tick(service.CODE_MS);
  assert.throws(() => service.finishRequest(id, code), { status: 404 });
});

test("just this once ends 12 hours after signing in", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1000 });
  const { id } = start();
  const code = service.approveRequest(id, { ...person, justOnce: true });
  assert.equal(service.finishRequest(id, code).device.until, 1000 + 12 * 60 * 60 * 1000);
});

test("the short code finds a waiting request, however it is typed", () => {
  const { id, shortCode } = start();
  assert.match(shortCode, /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
  assert.equal(service.findShortCode(shortCode.toLowerCase().replace("-", " ")), id);
  for (const wrong of ["", undefined, 5, "AAAA"]) assert.throws(() => service.findShortCode(wrong), { status: 404 });
  service.approveRequest(id, person);
  assert.throws(() => service.findShortCode(shortCode), { status: 404 });
});

test("the passkey a device saves is remembered for signing it out", () => {
  const { id } = start();
  const { device } = service.finishRequest(id, service.approveRequest(id, person));
  assert.equal(service.savedPasskey(device.id), undefined);
  service.notePasskey(device.id, 7);
  assert.equal(service.savedPasskey(device.id), 7);
});

test("a device is named by its browser and system", () => {
  const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0";
  const names = [
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36`, "Chrome on Windows", "computer"],
    [`Mozilla/5.0 (Windows NT 10.0; Win64; x64) ${chrome} Safari/537.36 Edg/140.0.0.0`, "Edge on Windows", "computer"],
    [`Mozilla/5.0 (Linux; Android 10; K) ${chrome} Mobile Safari/537.36`, "Chrome on Android", "phone"],
    [`Mozilla/5.0 (Linux; Android 10; K) SamsungBrowser/28.0 ${chrome} Safari/537.36`, "Samsung Internet on Android", "tablet"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1", "Safari on iPhone", "phone"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:140.0) Gecko/20100101 Firefox/140.0", "Firefox on Mac", "computer"],
    [undefined, "A browser", "computer"],
  ];
  for (const [userAgent, label, kind] of names) assert.deepEqual(deviceFrom(userAgent), { label, kind });
});

test("two addresses are the same connection only when that is certain", () => {
  assert.equal(compareConnections("203.0.113.5", "::ffff:203.0.113.5"), "same");
  assert.equal(compareConnections("203.0.113.5", "203.0.113.6"), "different");
  assert.equal(compareConnections("2001:db8:1:2::a", "2001:db8:1:2:ffff::b"), "same");
  assert.equal(compareConnections("2001:db8:1:2::a", "2001:db8:1:3::a"), "different");
  assert.equal(compareConnections("2001:db8:1:2::a", "203.0.113.5"), "unknown");
  // A proxy's address says nothing about the visitors behind it
  assert.equal(compareConnections("172.18.0.1", "172.18.0.1"), "unknown");
  assert.equal(compareConnections("192.168.1.5", "203.0.113.5"), "unknown");
  assert.equal(compareConnections("fd00::1", "fd00::1"), "unknown");
  assert.equal(compareConnections(undefined, undefined), "unknown");
});
