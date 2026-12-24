import { Box, Typography } from "@mui/material";

/** A line of a list (`ul`): what it is on the left, its value on the right */
export default function ListLine({ name, value, color, bold = false }) {
  const fontWeight = bold ? "bold" : undefined;
  return (
    <Box
      component="li"
      sx={{ display: "flex", justifyContent: "space-between", gap: 1, py: 0.5 }}
    >
      <Typography noWrap sx={{ minWidth: 0, fontWeight }}>
        {name}
      </Typography>
      <Typography sx={{ flexShrink: 0, fontWeight, color }}>{value}</Typography>
    </Box>
  );
}
