// The plain lists of Settings > Users (the household, open links, your
// passkeys): a row's text with its buttons beside it, below it on a narrow
// screen.
import { Box, Typography } from "@mui/material";

export function SettingsRow({ primary, secondary, children }) {
  return (
    <Box
      component="li"
      sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, py: 1 }}
    >
      <Box sx={{ flex: "1 1 16rem", minWidth: 0 }}>
        <Typography component="div" sx={{ overflowWrap: "anywhere" }}>
          {primary}
        </Typography>
        <Typography variant="body2" sx={{ color: "text.secondary" }}>
          {secondary}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", gap: 1 }}>{children}</Box>
    </Box>
  );
}

export function SettingsList({ label, children }) {
  return (
    <Box component="ul" aria-label={label} sx={{ listStyle: "none", m: 0, p: 0 }}>
      {children}
    </Box>
  );
}
