// Puts the assistant's changes into the global undo history, as if the user
// had made them: when a write tool's part finishes, one step is pushed (once
// per tool call). Called once from AssistantPanel, whose conversation stays
// mounted. See assistantUndoStep.js for the step, and "Budget assistant" in
// AGENTS.md for why the tab's own SSE events must not drop it (MainLayout).
import { useEffect, useRef } from "react";
import { push } from "../Undo/undoStack";
import { changeOfPart, stepFromChange } from "./assistantUndoStep";

export default function useAssistantUndo(messages) {
  const recordedRef = useRef(new Set());
  useEffect(() => {
    for (const message of messages) {
      for (const part of message.parts) {
        const change = changeOfPart(part);
        if (!change || recordedRef.current.has(part.toolCallId)) continue;
        recordedRef.current.add(part.toolCallId);
        const step = stepFromChange(change);
        if (step) push(step);
      }
    }
  }, [messages]);
}
