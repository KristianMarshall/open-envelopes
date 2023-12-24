import { Tab, Tabs } from "@mui/material";
import { Link, Outlet, useLocation } from "react-router-dom";

export default function SettingsLayout() {
  let location = useLocation();

  return (
    <>
      <Tabs
        value={location.pathname}
        sx={{ mb: 2 }}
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
      <Outlet />
    </>
  );
}
