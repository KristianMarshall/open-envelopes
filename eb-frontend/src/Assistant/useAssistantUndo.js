// Puts the assistant's changes into the global undo history, as if the user
// had made them: when a write tool's part finishes, one step is pushed (once
// per tool call). Called once from AssistantPanel, whose conversation stays
// mounted. See assistantUndoStep.js for the step, and docs/code/assistant.md
// ("SSE source ID") for why the tab's own SSE events must not drop it (MainLayout).
// It returns `markSeen(messages)`: call it before showing a saved
// conversation, so changes made in an earlier session aren't pushed again.
import { useCallback, useEffect, useRef } from "react";
import { push } from "../Undo/undoStack";
import {
  changeOfPart,
  finishedChangeIds,
  stepFromChange,
} from "./assistantUndoStep";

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

  return useCallback((loaded) => {
    for (const toolCallId of finishedChangeIds(loaded))
      recordedRef.current.add(toolCallId);
  }, []);
}
