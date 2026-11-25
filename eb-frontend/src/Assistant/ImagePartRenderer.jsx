// Shows an attached file in the chat. MUI X Chat's own `file` part is a
// 20px chip, too small to see what was attached, so AssistantPanel passes this
// as the `file` part's renderer. An image is a thumbnail up to 160px high (a
// click opens it full size in a new tab); the slices of one long screenshot
// are separate parts, so thumbnails sit side by side and wrap. A CSV file is a
// chip with its name that downloads it.
import { InsertDriveFile } from "@mui/icons-material";
import { Box, Chip } from "@mui/material";

export default function ImagePartRenderer({ part }) {
  if (part.mediaType === "text/csv") {
    return (
      <Chip
        component="a"
        href={part.url}
        download={part.filename}
        clickable
        icon={<InsertDriveFile />}
        label={part.filename ?? "file.csv"}
      />
    );
  }
  if (!part.mediaType?.startsWith("image/")) return null;
  return (
    <Box
      component="a"
      href={part.url}
      target="_blank"
      rel="noreferrer"
      sx={{ display: "inline-block", maxWidth: "100%", mr: 1, mb: 1, verticalAlign: "top" }}
    >
      <Box
        component="img"
        src={part.url}
        alt={part.filename ?? "Attached image"}
        sx={{ display: "block", maxWidth: "100%", maxHeight: 160, borderRadius: 2 }}
      />
    </Box>
  );
}
