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
        // The page may shrink below its widest content (a grid's full width)
        // to leave room for the docked Accounts panel, which never shrinks: a
        // grid is capped at its box's width and scrolls inside itself. Without
        // it the page overflowed under the panel, and <main> clips sideways
        // overflow, so the last columns couldn't be reached.
        "& > *": { minWidth: 0 },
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
