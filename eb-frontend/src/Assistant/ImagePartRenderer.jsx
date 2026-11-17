// Shows an attached image in the chat. MUI X Chat's own `file` part is a
// 20px chip, too small to see what was attached, so AssistantPanel passes this
// as the `file` part's renderer. A click opens the image full size in a new tab.
import { Box } from "@mui/material";

export default function ImagePartRenderer({ part }) {
  if (!part.mediaType?.startsWith("image/")) return null;
  return (
    <Box
      component="a"
      href={part.url}
      target="_blank"
      rel="noreferrer"
      sx={{ display: "block", maxWidth: "100%" }}
    >
      <Box
        component="img"
        src={part.url}
        alt={part.filename ?? "Attached image"}
        sx={{ display: "block", maxWidth: "100%", maxHeight: 240, borderRadius: 2 }}
      />
    </Box>
  );
}
