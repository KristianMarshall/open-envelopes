// The top bar's button that opens and closes the assistant (next to Undo and
// Redo). Shown only when the backend says the assistant is switched on.
import { SmartToy } from "@mui/icons-material";
import { IconButton, Tooltip } from "@mui/material";
import { use } from "react";
import { StateContext } from "../Context";

export default function AssistantButton() {
  const { assistantEnabled, assistantOpen, setAssistantOpen } =
    use(StateContext);
  if (!assistantEnabled) return null;

  return (
    // Not interactive: the panel's own buttons sit right under the tooltip
    <Tooltip title="Assistant" describeChild disableInteractive>
      <IconButton
        color="inherit"
        // The getting-started tour points at it (tours.js)
        data-tour="assistant"
        // Slimmer on phones, where the title and the other buttons need the room
        sx={{ p: { xs: 0.5, sm: 1 } }}
        aria-label={assistantOpen ? "Close assistant" : "Open assistant"}
        aria-expanded={assistantOpen}
        onClick={() => setAssistantOpen(!assistantOpen)}
      >
        <SmartToy />
      </IconButton>
    </Tooltip>
  );
}
