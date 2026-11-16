import { Outlet } from "react-router";
import RightSidebar from "../../Components/RightSidebar";
import { Box } from "@mui/system";
import AccountBalance from "../../Components/RightSidebar/AccountBalance";
import { List } from "@mui/material";
import usePageMediaQuery from "../../Hooks/usePageMediaQuery";

export default function AccountBalanceLayout() {
  const isBig = usePageMediaQuery("up", "bg");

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
