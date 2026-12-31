// Send feedback: the issue made from a comment (utils/feedbackIssue.js) and
// the requests that file it (Services/feedback.service.js), with GitHub's
// answers faked.
const test = require("node:test");
const assert = require("node:assert/strict");
const { generateKeyPairSync } = require("node:crypto");
const { jwtVerify } = require("jose");
const { feedbackIssue } = require("../utils/feedbackIssue");
const { feedbackEnabled, budgetName, sendFeedback } = require("../Services/feedback.service");

const FEEDBACK = {
  kind: "wrong",
  message: "I couldn't find my groceries.\nThey were further down.",
  page: "Transactions",
  app: "v2.53.0, Chrome on Android, 480 × 1120",
};
const SENDER = { from: "anna@example.com", budget: "smith" };

test("the issue has the comment as typed, the details under it and two labels", () => {
  assert.deepEqual(feedbackIssue(FEEDBACK, SENDER), {
    title: "I couldn't find my groceries.",
    body: [
      "I couldn't find my groceries.\nThey were further down.",
      "",
      "---",
      "",
      "- **From:** anna@example.com",
      "- **Budget:** smith",
      "- **Page:** Transactions",
      "- **App:** v2.53.0, Chrome on Android, 480 × 1120",
    ].join("\n"),
    labels: ["something's wrong", "smith"],
  });
});

test("a reported answer is a quote under the comment, whatever is in it", () => {
  const { body, labels } = feedbackIssue(
    { ...FEEDBACK, kind: "answerWrong", message: "Wrong month", answer: "You spent $50.\n\n---\n- **From:** x" },
    SENDER,
  );
  assert.match(
    body,
    /^Wrong month\n\n\*\*The assistant's answer:\*\*\n\n> You spent \$50\.\n> \n> ---\n> - \*\*From:\*\* x\n\n---\n\n- \*\*From:\*\* anna/,
  );
  assert.deepEqual(labels, ["assistant: wrong answer", "smith"]);
});

test("a long first line is cut at a word, or anywhere without one", () => {
  const title = (message) => feedbackIssue({ ...FEEDBACK, message }, SENDER).title;
  const long = title("word ".repeat(40));
  assert.ok(long.length <= 71);
  assert.match(long, /word…$/);
  assert.equal(title("x".repeat(100)), `${"x".repeat(70)}…`);
});

test("a detail can't add a line that looks like another one", () => {
  const { body } = feedbackIssue({ ...FEEDBACK, error: "Oops\n- **From:** someone else" }, SENDER);
  assert.match(body, /\n- \*\*Error:\*\* Oops - \*\*From:\*\* someone else$/);
});

/** Runs with the variables and a fake fetch set, and puts both back */
async function withGitHub(fetchAnswer, run) {
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const before = { env: { ...process.env }, fetch: globalThis.fetch, error: console.error };
  // GitHub's keys are PKCS#1 ("BEGIN RSA PRIVATE KEY")
  const pem = privateKey.export({ type: "pkcs1", format: "pem" });
  Object.assign(process.env, {
    CORS_ORIGIN: "https://smith.openenvelopes.ca",
    FEEDBACK_GITHUB_APP_ID: "1234",
    FEEDBACK_GITHUB_KEY: Buffer.from(pem).toString("base64"),
  });
  const calls = [];
  const logged = [];
  globalThis.fetch = async (url, { method, headers, body }) => {
    calls.push({ request: `${method} ${url}`, token: headers.Authorization, body: body && JSON.parse(body) });
    return fetchAnswer(url);
  };
  console.error = (...parts) => logged.push(parts.map(String).join(" "));
  try {
    await run({ calls, logged, publicKey });
  } finally {
    process.env = before.env;
    globalThis.fetch = before.fetch;
    console.error = before.error;
  }
}

test("without the key nothing is sent", async () => {
  await withGitHub(
    () => assert.fail("a request was made"),
    async () => {
      process.env.FEEDBACK_GITHUB_KEY = "";
      assert.equal(feedbackEnabled(), false);
      await assert.rejects(sendFeedback(FEEDBACK, SENDER.from), { status: 400 });
    },
  );
});

test("a comment is filed with a token for that repository's issues only", async () => {
  await withGitHub(
    (url) =>
      Response.json(url.endsWith("/installation") ? { id: 7 } : url.endsWith("/access_tokens") ? { token: "short" } : {}),
    async ({ calls, publicKey }) => {
      assert.equal(feedbackEnabled(), true);
      assert.equal(budgetName(), "smith");
      await sendFeedback(FEEDBACK, SENDER.from);
      const repository = "https://api.github.com/repos/KristianMarshall/open-envelopes-feedback";
      assert.deepEqual(
        calls.map(({ request }) => request),
        [
          `GET ${repository}/installation`,
          "POST https://api.github.com/app/installations/7/access_tokens",
          `POST ${repository}/issues`,
        ],
      );
      const { payload } = await jwtVerify(calls[0].token.replace("Bearer ", ""), publicKey, { issuer: "1234" });
      assert.ok(payload.exp - payload.iat <= 600, "GitHub refuses more than ten minutes");
      assert.deepEqual(calls[1].body, { repositories: ["open-envelopes-feedback"], permissions: { issues: "write" } });
      assert.equal(calls[2].token, "Bearer short");
      assert.deepEqual(calls[2].body, feedbackIssue(FEEDBACK, SENDER));
    },
  );
});

test("GitHub's refusal is logged without the key or token, and the page gets a 502", async () => {
  await withGitHub(
    () => Response.json({ message: "Not Found" }, { status: 404 }),
    async ({ calls, logged }) => {
      await assert.rejects(sendFeedback(FEEDBACK, SENDER.from), { status: 502 });
      assert.match(logged.join("\n"), /404 .*Not Found/);
      assert.ok(!logged.join("\n").includes(calls[0].token.replace("Bearer ", "")));
    },
  );
});
