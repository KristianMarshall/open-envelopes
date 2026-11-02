import { Tab, Tabs } from "@mui/material";
import { Link, Outlet, useLocation } from "react-router";

export default function SettingsLayout() {
  let location = useLocation();

  return (
    <>
      <Tabs
        value={location.pathname}
        variant="scrollable"
        scrollButtons="auto"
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
          nativeButton={false}
        />
        <Tab
          value={"/settings/accounts"}
          label="Accounts"
          to={"accounts"}
          component={Link}
          nativeButton={false}
        />
        <Tab
          value={"/settings/vendors"}
          label="Vendors"
          to={"vendors"}
          component={Link}
          nativeButton={false}
        />
        <Tab
          value={"/settings/display"}
          label="Display"
          to={"display"}
          component={Link}
          nativeButton={false}
        />
      </Tabs>
      <Outlet />
    </>
  );
}
