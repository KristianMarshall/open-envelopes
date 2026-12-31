// Tidies the chat's saved messages before they go back to the model. A reply
// that failed or was stopped part-way can end in reasoning with no answer or
// tool call after it (or be an empty assistant message), and OpenAI's models
// refuse a history with a reasoning item that has no following item, so every
// later message in that conversation would fail. The chat route passes the
// messages through `historyForModel` before `convertToModelMessages`; the
// saved conversation keeps them as they were. It also leaves out past web
// searches (webSearch.js): their results are only the links the panel shows
// (the page text is dropped as it streams), the answer after them is what
// counts, and a model of another provider, or one without search, can't take
// a provider's own search call. A question on a card (ask_question) that the
// user answered by typing has no result, and a call without one is refused, so
// it gets one that points to their message.
const { WEB_SEARCH } = require("./webSearch");

// Parts that answer within a step: text and tool calls
const isOutput = (part) =>
  part.type === "text" || part.type === "dynamic-tool" || part.type.startsWith("tool-");

// Reasoning stays only when the same step (up to the next step-start) goes
// on to an answer or a tool call
const keepFinishedReasoning = (parts) =>
  parts.filter((part, index) => {
    if (part.type !== "reasoning") return true;
    for (const later of parts.slice(index + 1)) {
      if (later.type === "step-start") return false;
      if (isOutput(later)) return true;
    }
    return false;
  });

const TYPED_INSTEAD = {
  answers: [],
  note: "The user didn't pick an answer; their next message is the reply.",
};
const closeQuestion = (part) =>
  part.type === "tool-ask_question" && part.state === "input-available"
    ? { ...part, state: "output-available", output: TYPED_INSTEAD }
    : part;

/**
 * @param {Array} messages - the chat's UI messages (validated)
 * @returns {Array} the same messages without unanswered reasoning or past web
 *   searches, with a result for each question the user didn't tap an answer
 *   to, and without assistant messages that have no answer or tool call left
 */
const historyForModel = (messages) =>
  messages
    .map((message) =>
      message.role === "assistant"
        ? {
            ...message,
            parts: keepFinishedReasoning(
              message.parts
                .filter((part) => part.type !== `tool-${WEB_SEARCH}`)
                .map(closeQuestion),
            ),
          }
        : message,
    )
    .filter((message) => message.role !== "assistant" || message.parts.some(isOutput));

// A long chat goes to the model as its newest messages only: it keeps
// working (the request holds the whole chat, which is saved as it is) and
// each reply costs less. The cut starts at a question, so the model's history
// starts with the user, as Anthropic's API requires.
const MAX_MODEL_MESSAGES = 40;

/**
 * @param {Array} messages - the chat's UI messages
 * @returns {{ messages: Array, leftOut: boolean }} the newest messages, at
 *   most MAX_MODEL_MESSAGES, starting with a user message, and whether older
 *   ones were left out
 */
const newestMessages = (messages) => {
  if (messages.length <= MAX_MODEL_MESSAGES) return { messages, leftOut: false };
  const newest = messages.slice(-MAX_MODEL_MESSAGES);
  const firstQuestion = newest.findIndex((message) => message.role === "user");
  return { messages: newest.slice(Math.max(firstQuestion, 0)), leftOut: true };
};

module.exports = { MAX_MODEL_MESSAGES, historyForModel, newestMessages };
