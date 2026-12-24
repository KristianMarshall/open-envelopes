// Sends a comment from Send feedback to the team as an issue in a private
// GitHub repository (docs/code/feedback.md). Only for the installs Kristian
// runs: it is on while the server has the key of the GitHub App that may
// write issues there, and nothing is sent without it. The key stays on the
// server; the browser only learns whether this is on. FEEDBACK_SOURCE=mock
// (the e2e backend) is on without a key and sends nothing.
const { createPrivateKey } = require("node:crypto");
const { SignJWT } = require("jose");
const ApiError = require("../utils/ApiError");
const { feedbackIssue } = require("../utils/feedbackIssue");

const OWNER = "KristianMarshall";
const REPOSITORY = "open-envelopes-feedback";
const TIMEOUT_MS = 10_000;

const isMock = () => process.env.FEEDBACK_SOURCE === "mock";

const feedbackEnabled = () =>
  isMock() || Boolean(process.env.FEEDBACK_GITHUB_APP_ID && process.env.FEEDBACK_GITHUB_KEY);

/** Which install this is: the first part of its address ("smith" for smith.openenvelopes.ca) */
const budgetName = () => new URL(process.env.CORS_ORIGIN.split(",")[0]).hostname.split(".")[0];

/** One request to GitHub's API; throws with GitHub's reason, never the token */
async function github(method, path, token, body) {
  const response = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "User-Agent": "open-envelopes",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const answer = await response.json().catch(() => null);
  if (!response.ok)
    throw new Error(`GitHub answered ${response.status} to ${method} ${path}: ${answer?.message}`);
  return answer;
}

/** The app's own token, signed with its key: good for ten minutes, and only for asking for the next one */
function appToken() {
  // Kept in base64 so the key's lines fit in one variable
  const key = createPrivateKey(Buffer.from(process.env.FEEDBACK_GITHUB_KEY, "base64"));
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT()
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(process.env.FEEDBACK_GITHUB_APP_ID)
    // A minute back, in case this server's clock is ahead of GitHub's
    .setIssuedAt(now - 60)
    .setExpirationTime(now + 9 * 60)
    .sign(key);
}

/** A token that can only write issues, in the feedback repository, for an hour */
async function issuesToken() {
  const token = await appToken();
  const { id } = await github("GET", `/repos/${OWNER}/${REPOSITORY}/installation`, token);
  const answer = await github("POST", `/app/installations/${id}/access_tokens`, token, {
    repositories: [REPOSITORY],
    permissions: { issues: "write" },
  });
  return answer.token;
}

/** Files the comment (what `feedbackIssue` takes); throws a 502 when it didn't get there */
async function sendFeedback(feedback, from) {
  if (!feedbackEnabled()) throw new ApiError(400, "This install doesn't send feedback.");
  const issue = feedbackIssue(feedback, { from, budget: budgetName() });
  if (isMock()) return;
  try {
    await github("POST", `/repos/${OWNER}/${REPOSITORY}/issues`, await issuesToken(), issue);
  } catch (error) {
    console.error("Feedback wasn't sent:", error);
    throw new ApiError(502, "The feedback couldn't be sent.");
  }
}

module.exports = { feedbackEnabled, budgetName, sendFeedback };
