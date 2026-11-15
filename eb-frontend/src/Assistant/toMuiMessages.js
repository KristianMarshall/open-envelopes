// Converts the AI SDK's UI messages (owned by useChat) to the messages MUI X
// Chat's ChatBox renders. Text and reasoning parts have the same shape in both;
// a tool part is `tool-<name>` (or `dynamic-tool`) in the AI SDK and
// `{ type: "tool", toolInvocation }` in MUI. A call that changes data carries
// a `summary` argument (a sentence for the user): it follows the tool's label
// in the card's title, so the approval card says what will happen. A memory
// note (remember) has no summary: its text follows the label instead.
// A show_chart call becomes a `data-chart` part (its input is the chart),
// which ChartPartRenderer draws; until its input has arrived it has no part.
import { toolLabel } from "./toolLabels";

const toolTitle = (toolName, input) => {
  const detail = toolName === "remember" ? input?.text : input?.summary;
  return typeof detail === "string"
    ? `${toolLabel(toolName)}: ${detail}`
    : toolLabel(toolName);
};

const toMuiPart = (part) => {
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

/**
 * @param {Array} messages - useChat's messages
 * @param {boolean} isStreaming - whether the last one is still arriving
 */
export const toMuiMessages = (messages, isStreaming) =>
  messages.map(({ id, role, parts, metadata }, index) => ({
    id,
    role,
    parts: parts.map(toMuiPart).filter(Boolean),
    metadata,
    status: isStreaming && index === messages.length - 1 ? "streaming" : "sent",
  }));
