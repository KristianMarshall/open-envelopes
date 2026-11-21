const test = require("node:test");
const assert = require("node:assert/strict");

process.env.CORS_ORIGIN ||= "http://localhost:3000";
const { startPending, takePending, checkSignIn } = require("../Services/passkey.service");

const fakeRequest = () => ({ session: {} });

test("a pending ceremony is taken once", () => {
  const req = fakeRequest();
  startPending(req, "pending", { challenge: "abc" });
  assert.equal(takePending(req, "pending").challenge, "abc");
  assert.throws(() => takePending(req, "pending"), { status: 400 });
});

test("a pending ceremony older than five minutes is refused", () => {
  const req = fakeRequest();
  req.session.pending = { challenge: "abc", time: Date.now() - 5 * 60 * 1000 - 1 };
  assert.throws(() => takePending(req, "pending"), { status: 400 });
  assert.equal(req.session.pending, undefined);
});

const handle = Buffer.from("user-handle");
const stored = { userID: 1, userHandle: handle, externalID: "id" };
const answer = (userHandle) => ({ id: "id", response: { userHandle } });

test("sign-in refuses an unknown passkey, another user's and a wrong user handle", async () => {
  const refused = { status: 401, message: "Passkey not recognised" };
  await assert.rejects(checkSignIn(answer(handle.toString("base64url")), undefined, {}), refused);
  await assert.rejects(
    checkSignIn(answer(handle.toString("base64url")), stored, { userID: 2 }),
    refused,
  );
  await assert.rejects(
    checkSignIn(answer(Buffer.from("other").toString("base64url")), stored, {}),
    refused,
  );
  // Only a request that listed the user's passkeys may get no user handle back
  await assert.rejects(checkSignIn(answer(undefined), stored, {}), refused);
});
