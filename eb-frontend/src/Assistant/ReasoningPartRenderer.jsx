// How a reply's reasoning shows in the assistant's chat: a collapsed
// <details> whose summary is the reasoning's title (reasoningTitle.js).
// AssistantPanel passes it to ChatBox as the "reasoning" part renderer.
import { Box } from "@mui/material";
import { ReasoningPart } from "#mui-x/chat";
import { reasoningTitle } from "./reasoningTitle";

const ReasoningRoot = (props) => (
  <Box
    component="details"
    {...props}
    sx={{ my: 0.5, fontSize: "caption.fontSize" }}
  />
);

const ReasoningSummary = ({ children, title, ...props }) => (
  <Box
    component="summary"
    {...props}
    title={title}
    sx={{
      display: "inline-flex",
      alignItems: "center",
      gap: 0.625,
      maxWidth: "100%",
      py: 0.25,
      color: "text.secondary",
      cursor: "pointer",
      userSelect: "none",
      listStyleType: "none",
      "&::-webkit-details-marker, &::marker": { display: "none" },
      "&::after": {
        content: '""',
        display: "inline-block",
        width: 5,
        height: 5,
        borderRight: "1.25px solid currentColor",
        borderBottom: "1.25px solid currentColor",
        transform: "rotate(-45deg)",
        transition: "transform 150ms ease",
        flexShrink: 0,
        ml: 0.25,
        opacity: 0.7,
      },
      "details[open] > &::after": { transform: "rotate(45deg)" },
      "&:hover::after": { opacity: 1 },
    }}
  >
    <Box
      component="span"
      sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
    >
      {title || children}
    </Box>
  </Box>
);

const ReasoningContent = (props) => (
  <Box
    component="div"
    {...props}
    sx={{
      mt: 0.5,
      ml: 1,
      pl: 1.25,
      borderLeft: 1,
      borderColor: "divider",
      fontSize: "body2.fontSize",
      color: "text.secondary",
      whiteSpace: "pre-wrap",
      lineHeight: 1.6,
    }}
  />
);

const slots = { root: ReasoningRoot, summary: ReasoningSummary, content: ReasoningContent };

export default function ReasoningPartRenderer({ part, ...props }) {
  return (
    <ReasoningPart
      {...props}
      part={part}
      slots={slots}
      slotProps={{ summary: { title: reasoningTitle(part.text) } }}
    />
  );
}
