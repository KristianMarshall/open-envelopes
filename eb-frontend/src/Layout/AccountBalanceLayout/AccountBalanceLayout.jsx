import Grid from "@mui/material/Unstable_Grid2";
import { Outlet } from "react-router-dom";
import AccountBalance from "../../Components/AccountBalance";
import { useState } from "react";

export default function AccountBalanceLayout() {
  const [isOpen, setIsOpen] = useState(true);
  return (
    <Grid container spacing={2} direction={"row-reverse"}>
      {/* 
      <Grid item xs={12}>
        <Typography variant="h3">Testing</Typography>
      </Grid> 
      */}
      <Grid item xs={12} md={isOpen ? 2.5 : 1}>
        <AccountBalance isOpen={isOpen} setIsOpen={setIsOpen} />
      </Grid>
      <Grid item xs={12} md={isOpen ? 9.5 : 11}>
        <Outlet />
      </Grid>
    </Grid>
  );
}
