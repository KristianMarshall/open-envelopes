// Converts the AI SDK's UI messages (owned by useChat) to the messages MUI X
// Chat's ChatBox renders. Text and reasoning parts have the same shape in both;
// a tool part is `tool-<name>` (or `dynamic-tool`) in the AI SDK and
// `{ type: "tool", toolInvocation }` in MUI. A call that changes data carries
// a `summary` argument (a sentence for the user): it is the card's whole
// title, so the approval card says what will happen. A memory note (remember)
// has no summary: its text follows the label instead.
// A show_chart call becomes a `data-chart` part (its input is the chart),
// which ChartPartRenderer draws; until its input has arrived it has no part.
// A message's reasoning parts become one `data-reasoning` part holding their
// texts, where the first one was (ReasoningPartRenderer lists them).
// An attached image (a `file` part) has a URL like /api/assistant/attachments/<id>,
// which becomes the backend's full URL so the image loads in development too.
import { apiUrl } from "../utils/api";
import { importTitle } from "./importTitle";
import { toolLabel } from "./toolLabels";

// A change's summary already says what will happen, so it is the whole title
const toolTitle = (toolName, input) => {
  if (toolName === "remember" && typeof input?.text === "string") {
    return `${toolLabel(toolName)}: ${input.text}`;
  }
  if (typeof input?.summary !== "string") return toolLabel(toolName);
  // The import's card also shows totals worked out from its rows
  if (toolName === "create_transactions" && input.transactions?.length > 0) {
    return importTitle(input.summary, input.transactions);
  }
  return input.summary;
};

const toMuiPart = (part) => {
  if (part.type === "file" && part.url.startsWith("/api/")) {
    return { ...part, url: apiUrl(part.url.slice("/api/".length)) };
  }
  if (part.type === "tool-show_chart") {
    return part.state === "input-streaming"
      ? null
      : { type: "data-chart", id: part.toolCallId, data: part.input };
  }
  if (part.type === "dynamic-tool" || part.type.startsWith("tool-")) {
    const { toolCallId, state, input, output, errorText, approval } = part;
    const toolName =
      part.type === "dynamic-tool" ? part.toolName : part.type.slice(5);
    return {
      type: "tool",
      toolInvocation: {
        toolCallId,
        toolName: toolTitle(toolName, input),
        state,
        input,
        output,
        errorText,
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

/**
 * @param {Array} messages - useChat's messages
 * @param {boolean} isStreaming - whether the last one is still arriving
 */
export const toMuiMessages = (messages, isStreaming) =>
  messages
    .map(({ id, role, parts, metadata }, index) => ({
      id,
      role,
      parts: mergeReasoning(parts).map(toMuiPart).filter(Boolean),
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
