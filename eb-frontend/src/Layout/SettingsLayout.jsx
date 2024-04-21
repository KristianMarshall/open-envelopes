import { Tab, Tabs } from "@mui/material";
import { Suspense } from "react";
import { Link, Outlet, useLocation } from "react-router-dom";
import LoadingSpinner from "../Components/LoadingSpinner/LoadingSpinner";

export default function SettingsLayout() {
  let location = useLocation();

  return (
    <>
      <Tabs
        value={location.pathname}
        sx={{
          mb: 2,
          position: "sticky",
          top: "3.5rem",
          zIndex: "speedDial",
          backgroundColor: "background.default",
        }}
        aria-label="settings nav tabs"
      >
        <Tab
          value={"/settings"}
          label="Budget Config"
          to={"/settings"}
          component={Link}
        />
        <Tab
          value={"/settings/accounts"}
          label="Accounts"
          to={"accounts"}
          component={Link}
        />
        <Tab
          value={"/settings/vendors"}
          label="Vendors"
          to={"vendors"}
          component={Link}
        />
      </Tabs>
      <Suspense fallback={<LoadingSpinner />}>
        <Outlet />
      </Suspense>
    </>
  );
}
