import { Box, Typography } from "@mui/material";
import { UploadFile } from "@mui/icons-material";

/** Covers the page while a file is dragged over it (useFileDrop) */
export default function DropOverlay() {
  return (
    <Box
      sx={{
        position: "fixed",
        inset: 0,
        zIndex: "modal",
        // The drop is the window's, and what is below may take it
        pointerEvents: "none",
        p: 3,
        color: "common.white",
        bgcolor: "rgba(0, 0, 0, 0.75)",
      }}
    >
      <Box
        sx={{
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 2,
          border: "3px dashed",
          borderRadius: 4,
        }}
      >
        <UploadFile sx={{ fontSize: 56 }} />
        <Typography variant="h4" component="p">
          Drop to import
        </Typography>
      </Box>
    </Box>
  );
}
