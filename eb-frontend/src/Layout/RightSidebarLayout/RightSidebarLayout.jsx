import { Outlet } from "react-router-dom";
import RightSidebar from "../../Components/RightSidebar";
import { Box, useTheme } from "@mui/system";
import AccountBalance from "../../Components/RightSidebar/AccountBalance";
import { List, useMediaQuery } from "@mui/material";

export default function AccountBalanceLayout() {
  const theme = useTheme();
  const isBig = useMediaQuery(theme.breakpoints.up("bg"));

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: isBig ? undefined : "column",
        flexGrow: 1,
      }}
    >
      {!isBig && (
        <List dense>
          <AccountBalance />
        </List>
      )}
      <Outlet />
      <RightSidebar />
    </Box>
  );
}
