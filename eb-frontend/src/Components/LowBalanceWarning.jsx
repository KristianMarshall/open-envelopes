import { WarningAmber } from "@mui/icons-material";
import { Tooltip } from "@mui/material";

const LowBalanceWarning = ({ size }) => {
  return (
    <Tooltip
      title="You need to cover this balance to ensure your budget is accurate"
      primaryTypographyProps={{ align: "center" }}
      arrow
    >
      <WarningAmber fontSize={size} color="error" />
    </Tooltip>
  );
};

export default LowBalanceWarning;
