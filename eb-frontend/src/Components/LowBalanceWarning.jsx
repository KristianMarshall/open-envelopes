import { WarningAmber } from "@mui/icons-material";
import { Tooltip, Typography } from "@mui/material";

const LowBalanceWarning = ({ size }) => {
  return (
    <Tooltip
      title={
        <Typography align="center">
          You need to cover this balance to ensure your budget is accurate
        </Typography>
      }
      arrow
    >
      <WarningAmber fontSize={size} color="error" />
    </Tooltip>
  );
};

export default LowBalanceWarning;
