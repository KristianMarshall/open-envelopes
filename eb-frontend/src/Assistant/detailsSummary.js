// The one-line <summary> the assistant's chat uses for things it folds away
// (a reply's reasoning, its sources): secondary text with a chevron that turns
// when its <details> opens. Used by ReasoningPartRenderer and SourcesPartRenderer.
export const summarySx = {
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
