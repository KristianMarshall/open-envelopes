import { Outlet, useLoaderData } from "react-router-dom";
import { Box, Toolbar, Snackbar, Alert } from "@mui/material";
import { LocalizationProvider } from "@mui/x-date-pickers";
import { AdapterLuxon } from "@mui/x-date-pickers/AdapterLuxon";
import TopBar from "../Components/Topbar/Topbar";
import Sidebar from "../Components/Sidebar/Sidebar";
import { useState } from "react";
import { Container } from "@mui/system";
import { Login } from "../Pages/Login";

//TODO: add titles like this https://stackoverflow.com/questions/70655186/is-it-possible-to-use-multiple-outlets-in-a-component-in-react-router-v6

export default function MainLayout() {
  const { userError } = useLoaderData();

  const [snackbar, setSnackbar] = useState(null);
  const [loginOpen, setLoginOpen] = useState(userError ? true : false);

  return (
    <LocalizationProvider dateAdapter={AdapterLuxon} adapterLocale="en-gb">
      <Box sx={{ display: "flex", width: "100%" }}>
        <TopBar />
        <Sidebar />
        <Box
          component="main"
          sx={{ flexGrow: 1, px: { xs: 2, sm: 3 }, overflow: "auto" }}
        >
          <Container maxWidth="xl" disableGutters>
            <Toolbar />
            <Outlet />
          </Container>
        </Box>
      </Box>
      {!!snackbar && (
        <Snackbar
          open
          anchorOrigin={{ vertical: "top", horizontal: "center" }}
          onClose={() => setSnackbar(null)}
          autoHideDuration={6000}
        >
          <Alert {...snackbar} onClose={() => setSnackbar(null)} />
        </Snackbar>
      )}
      <Login open={loginOpen} setOpen={setLoginOpen} />
    </LocalizationProvider>
  );
}
