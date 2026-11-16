// How a reply's reasoning shows in the assistant's chat: one collapsed
// <details> whose summary is the latest reasoning's title (reasoningTitle.js);
// opened, it lists every reasoning step as its own <details>. toMuiMessages
// merges a message's reasoning parts into one `data-reasoning` part (its data
// is `{ texts }`) and AssistantPanel passes this as that part's renderer.
import { Box } from "@mui/material";
import { reasoningTitle } from "./reasoningTitle";

// A one-line summary with a chevron that turns when its <details> opens
const summarySx = {
  display: "flex",
  alignItems: "center",
  gap: 0.625,
  py: 0.25,
  color: "text.secondary",
  cursor: "pointer",
  userSelect: "none",
  listStyleType: "none",
  "&::-webkit-details-marker, &::marker": { display: "none" },
  "&::after": {
    content: '""',
    flexShrink: 0,
    width: 5,
    height: 5,
    borderRight: "1.25px solid currentColor",
    borderBottom: "1.25px solid currentColor",
    transform: "rotate(-45deg)",
    transition: "transform 150ms ease",
    opacity: 0.7,
  },
  "details[open] > &::after": { transform: "rotate(45deg)" },
  "&:hover::after": { opacity: 1 },
};

const Title = ({ text }) => (
  <Box
    component="span"
    sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
  >
    {reasoningTitle(text)}
  </Box>
);

export default function ReasoningPartRenderer({ part }) {
  const { texts } = part.data;
  return (
    <Box component="details" sx={{ my: 0.5, fontSize: "caption.fontSize" }}>
      <Box component="summary" sx={summarySx}>
        <Title text={texts[texts.length - 1]} />
      </Box>
      <Box sx={{ ml: 1, pl: 1.25, borderLeft: 1, borderColor: "divider" }}>
        {texts.map((text, index) => (
          // eslint-disable-next-line @eslint-react/no-array-index-key -- steps only grow at the end, so the index is stable
          <Box component="details" key={index}>
            <Box component="summary" sx={summarySx}>
              <Title text={text} />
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
