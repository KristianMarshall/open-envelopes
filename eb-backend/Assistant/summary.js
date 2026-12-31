// Conversation summaries: after a reply is saved, the model that answered
// writes a few lines on what was discussed and decided, stored with the
// conversation (search_memory looks through them). One extra model call, so
// it is made only when the conversation has no summary yet or has grown by
// MIN_NEW_MESSAGES since the last one. A new summary is written from the
// previous one and the messages since, so a long chat's start stays in it (a
// long chat goes to the model as its newest messages and this summary). A
// failure is logged and ignored.
const { generateText } = require("ai");
const { assistantConversationTable } = require("../db/queries");

const MIN_NEW_MESSAGES = 6;
// At most this much of the messages since the last summary (the newest part)
const MAX_TRANSCRIPT_CHARS = 12000;
const MAX_SUMMARY_CHARS = 1000;

/** Whether a conversation of `messageCount` messages needs a (new) summary. */
const needsSummary = ({ summary, summaryCount }, messageCount) =>
  !summary || messageCount - summaryCount >= MIN_NEW_MESSAGES;

// What a part says: its text, or a question on a card with the answer tapped
const partText = (part) => {
  if (part.type === "text") return part.text;
  if (part.type !== "tool-ask_question" || !part.output?.answers?.length) return "";
  return `${part.input.question} (The user picked: ${part.output.answers.join(", ")})`;
};

/** The conversation as plain "User: ... / Assistant: ..." lines (text and answered questions). */
const transcript = (messages) => {
  const lines = messages
    .map((message) => {
      const text = (message.parts ?? [])
        .map(partText)
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      return text && `${message.role === "user" ? "User" : "Assistant"}: ${text}`;
    })
    .filter(Boolean)
    .join("\n");
  return lines.slice(-MAX_TRANSCRIPT_CHARS);
};

const SYSTEM =
  "You write short summaries of conversations between a user and a budgeting assistant. " +
  "Say in two to four plain sentences what was discussed and what was decided or changed. " +
  "When there is a summary so far, write one summary of the whole conversation: keep what " +
  "it says that still holds and add what came after. " +
  "Leave out account or card numbers and passwords.";

/** The prompt: the summary so far (if any) and the newer part of the conversation. */
const summaryPrompt = (previous, body) =>
  previous
    ? `The summary so far:\n${previous}\n\nThe conversation since then:\n\n${body}`
    : `Summarize the conversation below.\n\n${body}`;

/**
 * Summarises the saved conversation when the rule says so. `settings` is
 * modelSettings() of the model the chat used.
 */
async function summarizeConversation({ userID, conversationID, messages, settings }) {
  try {
    const state = await assistantConversationTable.getSummaryState(userID, conversationID);
    if (!needsSummary(state, messages.length)) return;
    // With a summary, only the messages it doesn't cover yet
    const body = transcript(state.summary ? messages.slice(state.summaryCount) : messages);
    if (body === "") return;
    const { text } = await generateText({
      ...settings,
      system: SYSTEM,
      prompt: summaryPrompt(state.summary, body),
      maxOutputTokens: 2000,
    });
    const summary = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (summary !== "")
      await assistantConversationTable.saveSummary(userID, conversationID, summary, messages.length);
  } catch (error) {
    console.error("Summarising the conversation failed:", error);
  }
}

module.exports = { MIN_NEW_MESSAGES, needsSummary, transcript, summaryPrompt, summarizeConversation };
