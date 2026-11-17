// Tidies the chat's saved messages before they go back to the model. A reply
// that failed or was stopped part-way can end in reasoning with no answer or
// tool call after it (or be an empty assistant message), and OpenAI's models
// refuse a history with a reasoning item that has no following item, so every
// later message in that conversation would fail. The chat route passes the
// messages through `historyForModel` before `convertToModelMessages`; the
// saved conversation keeps them as they were.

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

/**
 * @param {Array} messages - the chat's UI messages (validated)
 * @returns {Array} the same messages without unanswered reasoning, and without
 *   assistant messages that have no answer or tool call left
 */
const historyForModel = (messages) =>
  messages
    .map((message) =>
      message.role === "assistant"
        ? { ...message, parts: keepFinishedReasoning(message.parts) }
        : message,
    )
    .filter((message) => message.role !== "assistant" || message.parts.some(isOutput));

module.exports = { historyForModel };
