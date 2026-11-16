// How a reply's reasoning shows in the assistant's chat: one collapsed
// <details> whose summary is the latest reasoning's title (reasoningTitle.js);
// opened, it lists every reasoning step as its own <details>. toMuiMessages
// merges a message's reasoning parts into one `data-reasoning` part (its data
// is `{ texts }`) and AssistantPanel passes this as that part's renderer.
import { Box } from "@mui/material";
import { reasoningTitle } from "./reasoningTitle";

const summarySx = {
  display: "block",
  py: 0.25,
  color: "text.secondary",
  cursor: "pointer",
  userSelect: "none",
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

export default function ReasoningPartRenderer({ part }) {
  const { texts } = part.data;
  return (
    <Box component="details" sx={{ my: 0.5, fontSize: "caption.fontSize" }}>
      <Box component="summary" sx={summarySx}>
        {reasoningTitle(texts[texts.length - 1])}
      </Box>
      <Box sx={{ ml: 1, pl: 1.25, borderLeft: 1, borderColor: "divider" }}>
        {texts.map((text, index) => (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- steps only grow at the end, so the index is stable
          <Box component="details" key={index}>
            <Box component="summary" sx={summarySx}>
              {reasoningTitle(text)}
            </Box>
            <Box
              sx={{
                ml: 1,
                fontSize: "body2.fontSize",
                color: "text.secondary",
                whiteSpace: "pre-wrap",
                lineHeight: 1.6,
              }}
            >
              {text}
            </Box>
          </Box>
        ))}
      </Box>
    </Box>
  );
}
