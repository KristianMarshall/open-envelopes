import { Typography } from "@mui/material";
import { formatMoney, getCurrencyColour } from "../../../utils/common";

/** One of the import's amounts, coloured as in the grid */
export default function Money({ amount }) {
  return (
    <Typography
      component="span"
      variant="body2"
      sx={{ color: getCurrencyColour(amount), whiteSpace: "nowrap" }}
    >
      {formatMoney(amount)}
    </Typography>
  );
}
