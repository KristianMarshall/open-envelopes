import { Outlet } from "react-router-dom";
import RightSidebar from "../../Components/RightSidebar";
import { Box } from "@mui/system";

export default function AccountBalanceLayout() {
  return (
    <Box sx={{ display: "flex", flexGrow: 1 }}>
      <Outlet />
      <RightSidebar />
    </Box>
  );
}
