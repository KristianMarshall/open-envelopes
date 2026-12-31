// Converts the AI SDK's UI messages (owned by useChat) to the messages MUI X
// Chat's ChatBox renders. Text and reasoning parts have the same shape in both;
// a tool part is `tool-<name>` (or `dynamic-tool`) in the AI SDK and
// `{ type: "tool", toolInvocation }` in MUI. A call that changes data carries
// a `summary` argument (a sentence for the user): it is the card's whole
// title, so the approval card says what will happen. A memory note (remember)
// has no summary: its text follows the label instead, and "(household)" when
// it is shared. A web search (the provider's own) says what it searched for:
// Anthropic's call has the query in its input, OpenAI's in its result's
// `action` (or the page it opened). A message's sources (`source-url` parts,
// one per cited page) become one `data-sources` part, each address once,
// where the first one was (SourcesPartRenderer folds them into a line). A
// failed call shows
// the first line of its error (cut at 120 characters); the whole error goes
// into the collapsed Input section, after the arguments.
// A show_chart call becomes a `data-chart` part (its input is the chart),
// which ChartPartRenderer draws; until its input has arrived it has no part.
// An ask_question call becomes a `data-question` part (QuestionPartRenderer):
// the question with its answers to tap while it waits, then the ones picked. It
// waits only in the newest message: once the user has typed instead, it is over.
// Several asked at once show one by one, numbered: the next one appears when
// the one before it is answered (questionPlace).
// A message's reasoning parts become one `data-reasoning` part holding their
// texts, where the first one was (ReasoningPartRenderer lists them).
// An attached image (a `file` part) has a URL like /api/assistant/attachments/<id>,
// which becomes the backend's full URL so the image loads in development too.
import { apiUrl } from "../utils/api";
import { importTitle } from "./importTitle";
import { toolLabel } from "./toolLabels";

const siteOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return undefined;
  }
};

// A web search's card title: what it looked for, or the page it opened or
// looked in. Anthropic's call has `query` in its input; OpenAI's has `action`
// in its result.
const searchTitle = (input, output) => {
  const action = output?.action;
  const query =
    typeof input?.query === "string"
      ? input.query
      : action?.type === "search"
        ? (action.query ?? action.queries?.join(", "))
        : undefined;
  if (query) return `${toolLabel("web_search")}: ${query}`;
  const site = typeof action?.url === "string" ? siteOf(action.url) : undefined;
  if (site) return `${action.type === "findInPage" ? "Searched a page" : "Opened a page"}: ${site}`;
  return toolLabel("web_search");
};

// A change's summary already says what will happen, so it is the whole title
const toolTitle = (toolName, input, output) => {
  if (toolName === "remember" && typeof input?.text === "string") {
    return `${toolLabel(toolName)}: ${input.text}${input.shared === true ? " (household)" : ""}`;
  }
  if (toolName === "web_search") return searchTitle(input, output);
  if (typeof input?.summary !== "string") return toolLabel(toolName);
  // The import's card also shows totals worked out from its rows
  if (
    ["create_transactions", "import_transactions"].includes(toolName) &&
    input.transactions?.length > 0
  ) {
    return importTitle(input.summary, input.transactions);
  }
  return input.summary;
};

// The longest error a tool card shows under its title
const MAX_ERROR_LENGTH = 120;

/**
 * A failed call's error for the card: its first line, cut short. A broken
 * call's validation error is one very long line and a report after it.
 */
const errorLine = (errorText) => {
  const line = (errorText.split("\n").find((text) => text.trim()) ?? "").trim();
  return line.length > MAX_ERROR_LENGTH
    ? `${line.slice(0, MAX_ERROR_LENGTH)}…`
    : line;
};

/**
 * The card's Input section for a failed call whose error was cut short: the
 * arguments (as MUI formats them) and then the whole error, as one text,
 * which MUI shows as it is
 */
const inputWithError = (input, errorText) => {
  if (input === undefined) return errorText;
  const args = typeof input === "string" ? input : JSON.stringify(input, null, 2);
  return `${args}\n\n${errorText}`;
};

/**
 * A long error is cut to its first line, and the whole text goes behind the
 * Input section's arrow with the arguments
 */
function shortenedError(state, input, errorText) {
  if (state !== "output-error" || !errorText) return { input, errorText };
  const line = errorLine(errorText);
  if (line === errorText.trim()) return { input, errorText };
  return { input: inputWithError(input, errorText), errorText: line };
}

const isQuestion = (part) => part.type === "tool-ask_question" && part.state !== "output-error";

// Which of the questions asked in the same step a call is ("2 of 3"), and
// whether an earlier one is still open, so this one doesn't show yet
const questionPlace = (part, parts) => {
  const at = parts.indexOf(part);
  const from = parts.findLastIndex((one, index) => index < at && one.type === "step-start") + 1;
  const end = parts.findIndex((one, index) => index > at && one.type === "step-start");
  const together = parts.slice(from, end === -1 ? undefined : end).filter(isQuestion);
  const index = together.indexOf(part);
  return {
    number: index + 1,
    count: together.length,
    hidden: together.slice(0, index).some((one) => one.state !== "output-available"),
  };
};

const toMuiPart = (part, isLast, parts) => {
  if (part.type === "file" && part.url.startsWith("/api/")) {
    return { ...part, url: apiUrl(part.url.slice("/api/".length)) };
  }
  if (part.type === "tool-show_chart") {
    return part.state === "input-streaming"
      ? null
      : { type: "data-chart", id: part.toolCallId, data: part.input };
  }
  // A call the model got wrong is a failed tool card, like any other
  if (isQuestion(part)) {
    const { hidden, number, count } = questionPlace(part, parts);
    return hidden || part.state === "input-streaming"
      ? null
      : {
          type: "data-question",
          id: part.toolCallId,
          data: {
            ...part.input,
            toolCallId: part.toolCallId,
            number,
            count,
            waiting: isLast && part.state === "input-available",
            answers: part.output?.answers ?? [],
          },
        };
  }
  if (part.type === "dynamic-tool" || part.type.startsWith("tool-")) {
    const { toolCallId, state, input, output, errorText, approval } = part;
    const toolName =
      part.type === "dynamic-tool" ? part.toolName : part.type.slice(5);
    return {
      type: "tool",
      toolInvocation: {
        toolCallId,
        toolName: toolTitle(toolName, input, output),
        state,
        ...shortenedError(state, input, errorText),
        output,
        // The id Approve and Deny answer with (useChat's addToolApprovalResponse)
        approvalId: approval?.id,
      },
    };
  }
  return part;
};

// Some providers (Azure's GPT models) send reasoning with no text; a step
// with nothing to read is left out, and so is the row when no step has text
const mergeReasoning = (parts) => {
  const texts = parts
    .filter((p) => p.type === "reasoning" && p.text.trim())
    .map((p) => p.text);
  let placed = false;
  return parts.flatMap((part) => {
    if (part.type !== "reasoning") return [part];
    if (placed || texts.length === 0) return [];
    placed = true;
    return [{ type: "data-reasoning", id: "reasoning", data: { texts } }];
  });
};

// A web search's answer can cite dozens of pages: one part lists them all
const mergeSources = (parts) => {
  const sources = [
    ...new Map(
      parts
        .filter((part) => part.type === "source-url")
        .map(({ url, title }) => [url, { url, title }]),
    ).values(),
  ];
  let placed = false;
  return parts.flatMap((part) => {
    if (part.type !== "source-url") return [part];
    if (placed) return [];
    placed = true;
    return [{ type: "data-sources", id: "sources", data: { sources } }];
  });
};

/**
 * @param {Array} messages - useChat's messages
 * @param {boolean} isStreaming - whether the last one is still arriving
 */
export const toMuiMessages = (messages, isStreaming) =>
  messages
    .map(({ id, role, parts, metadata }, index) => ({
      id,
      role,
      parts: mergeSources(mergeReasoning(parts))
        .map((part) => toMuiPart(part, index === messages.length - 1, parts))
        .filter(Boolean),
      metadata,
      status: isStreaming && index === messages.length - 1 ? "streaming" : "sent",
    }))
    // A reply that failed before it said anything would be an empty bubble
    // (the error shows below the chat); one still arriving stays
    .filter(
      (message) =>
        message.role !== "assistant" ||
        message.parts.length > 0 ||
        message.status === "streaming",
    );
