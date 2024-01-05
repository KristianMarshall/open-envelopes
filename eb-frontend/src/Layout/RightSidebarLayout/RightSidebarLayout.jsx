import { Outlet } from "react-router-dom";
import RightSidebar from "../../Components/RightSidebar";
import { useState } from "react";
import { Box } from "@mui/system";

export default function AccountBalanceLayout() {
  const [isOpen, setIsOpen] = useState(true);

  return (
    <Box sx={{ display: "flex", flexGrow: 1 }}>
      <Outlet />
      <RightSidebar isOpen={isOpen} setIsOpen={setIsOpen} />
    </Box>
  );
}
