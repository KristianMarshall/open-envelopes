import { Box, Chip, Typography } from "@mui/material";
import { useLoaderData } from "react-router";
import { LIST_VIEW_CARD_PADDING } from "../../Hooks/useListView";
import { currencyFormatter } from "../../utils/common";
import { transferCardText } from "./transferCardText";

/**
 * A transfer in the grid's list view (phones): its title and the amount, then
 * its details (see transferCardText). An Extra one gets a chip.
 */
export function TransferCard({ row }) {
  const { categoryMap } = useLoaderData();
  const { title, details } = transferCardText(row, categoryMap);

  return (
    <Box
      sx={{
        width: "100%",
        height: "100%",
        minWidth: 0,
        px: LIST_VIEW_CARD_PADDING,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        gap: 0.5,
      }}
    >
      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
        <Typography noWrap sx={{ fontWeight: "bold", minWidth: 0 }}>
          {title}
        </Typography>
        <Typography sx={{ fontWeight: "bold", flexShrink: 0 }}>
          {currencyFormatter.format(row.catTranAmt)}
        </Typography>
      </Box>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
        <Typography
          variant="body2"
          noWrap
          sx={{ color: "text.secondary", minWidth: 0, flexGrow: 1 }}
        >
          {details}
        </Typography>
        {Boolean(row.catTranExtra) && (
          <Chip label="Extra" size="small" variant="outlined" />
        )}
      </Box>
    </Box>
  );
}
