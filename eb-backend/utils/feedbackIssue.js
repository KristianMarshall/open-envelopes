// The GitHub issue made from a comment sent with Send feedback
// (Services/feedback.service.js files it; docs/code/feedback.md).

// What the form's choices are called in the issue's label. The last three are
// Report this answer's, in the assistant
const KINDS = {
  wrong: "something's wrong",
  idea: "idea",
  other: "something else",
  answerWrong: "assistant: wrong answer",
  answerHarmful: "assistant: harmful answer",
  answerOther: "assistant: other",
};

const TITLE_LENGTH = 70;

/** The comment's first line, cut at a word, as the issue's title */
function issueTitle(message) {
  const line = message.trim().split("\n")[0].replace(/\s+/g, " ").trim();
  if (line.length <= TITLE_LENGTH) return line;
  const cut = line.slice(0, TITLE_LENGTH);
  return `${cut.slice(0, cut.lastIndexOf(" ") + 1 || TITLE_LENGTH).trim()}…`;
}

/** The answer as a quote, so nothing in it can pass for the comment or a detail */
const quoted = (answer) =>
  `**The assistant's answer:**\n\n${answer.trim().replace(/^/gm, "> ")}`;

/**
 * The issue's title, body and labels. The comment stays as it was typed; the
 * details under it are what the form showed as sent along, and the assistant's
 * answer when one was reported with it.
 *
 * @param {{ kind: string, message: string, page: string, app: string, error?: string, answer?: string }} feedback
 * @param {{ from: string, budget: string }} sender - From the session and the server's settings, never from the form
 */
function feedbackIssue({ kind, message, page, app, error, answer }, { from, budget }) {
  const details = { From: from, Budget: budget, Page: page, App: app, Error: error };
  const lines = Object.entries(details)
    .filter(([, value]) => value)
    // On one line each, so a value can't pass for another detail
    .map(([name, value]) => `- **${name}:** ${value.replace(/\s+/g, " ")}`);
  return {
    title: issueTitle(message),
    body: [message.trim(), ...(answer ? [quoted(answer)] : []), "---", lines.join("\n")].join("\n\n"),
    labels: [KINDS[kind], budget],
  };
}

module.exports = { KINDS, feedbackIssue };
