// Conversation summaries: after a reply is saved, the model that answered
// writes a few lines on what was discussed and decided, stored with the
// conversation (search_memory looks through them). One extra model call, so
// it is made only when the conversation has no summary yet or has grown by
// MIN_NEW_MESSAGES since the last one. A failure is logged and ignored.
const { generateText } = require("ai");
const { assistantConversationTable } = require("../db/queries");

const MIN_NEW_MESSAGES = 6;
// The newest part of a long conversation is what the summary is made from
const MAX_TRANSCRIPT_CHARS = 12000;
const MAX_SUMMARY_CHARS = 1000;

/** Whether a conversation of `messageCount` messages needs a (new) summary. */
const needsSummary = ({ summary, summaryCount }, messageCount) =>
  !summary || messageCount - summaryCount >= MIN_NEW_MESSAGES;

/** The conversation as plain "User: ... / Assistant: ..." lines (text parts only). */
const transcript = (messages) => {
  const lines = messages
    .map((message) => {
      const text = (message.parts ?? [])
        .map((part) => (part.type === "text" ? part.text : ""))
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
  "Leave out account or card numbers and passwords.";

/**
 * Summarises the saved conversation when the rule says so. `settings` is
 * modelSettings() of the model the chat used.
 */
async function summarizeConversation({ userID, conversationID, messages, settings }) {
  try {
    const state = await assistantConversationTable.getSummaryState(userID, conversationID);
    if (!needsSummary(state, messages.length)) return;
    const body = transcript(messages);
    if (body === "") return;
    const { text } = await generateText({
      ...settings,
      system: SYSTEM,
      prompt: `Summarize the conversation below.\n\n${body}`,
      maxOutputTokens: 2000,
    });
    const summary = text.trim().slice(0, MAX_SUMMARY_CHARS);
    if (summary !== "")
      await assistantConversationTable.saveSummary(userID, conversationID, summary, messages.length);
  } catch (error) {
    console.error("Summarising the conversation failed:", error);
  }
}

module.exports = { MIN_NEW_MESSAGES, needsSummary, transcript, summarizeConversation };
