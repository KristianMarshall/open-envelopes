// Converts the AI SDK's UI messages (owned by useChat) to the messages MUI X
// Chat's ChatBox renders. Text and reasoning parts have the same shape in both;
// a tool part is `tool-<name>` (or `dynamic-tool`) in the AI SDK and
// `{ type: "tool", toolInvocation }` in MUI.
import { toolLabel } from "./toolLabels";

const toMuiPart = (part) => {
  if (part.type === "dynamic-tool" || part.type.startsWith("tool-")) {
    const { toolCallId, state, input, output, errorText } = part;
    const toolName =
      part.type === "dynamic-tool" ? part.toolName : part.type.slice(5);
    return {
      type: "tool",
      toolInvocation: {
        toolCallId,
        toolName: toolLabel(toolName),
        state,
        input,
        output,
        errorText,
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
  messages.map(({ id, role, parts }, index) => ({
    id,
    role,
    parts: parts.map(toMuiPart),
    status: isStreaming && index === messages.length - 1 ? "streaming" : "sent",
  }));
