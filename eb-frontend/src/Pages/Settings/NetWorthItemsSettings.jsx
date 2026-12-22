import { Box } from "@mui/material";
import NetWorthItems from "../NetWorth/NetWorthItems";

// Settings > Net Worth: the items editor of the Net Worth page's settings
// dialog, as a section. Its loader is netWorthItemsLoader (index.js).
export function NetWorthItemsSettings() {
  return (
    <Box sx={{ maxWidth: 640 }}>
      <NetWorthItems />
    </Box>
  );
}
