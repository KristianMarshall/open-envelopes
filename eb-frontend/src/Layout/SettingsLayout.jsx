// Settings' frame (plan: docs/features/settings-navigation.md). On a wide page
// (1536px, by the page's width: room for the list, Budget Config's table and
// its own panel) the list of sections sits beside the open one, and /settings
// opens Budget Config. On a narrow one (the Fold) /settings is
// the list, and a section opens full width under a bar with a back arrow.
// The sections, their titles and routes come from Pages/Settings/sections.jsx.
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { ArrowBack } from "@mui/icons-material";
import { Link, Navigate, Outlet, useLocation, useRouteLoaderData } from "react-router";
import { routeIds } from "../Routes/routes";
import usePageMediaQuery from "../Hooks/usePageMediaQuery";
import SettingsNav from "../Pages/Settings/SettingsNav";
import { SETTINGS_SECTIONS, visibleGroups } from "../Pages/Settings/sections";

const Title = ({ children }) => (
  <Typography variant="h5" component="h2">
    {children}
  </Typography>
);

export default function SettingsLayout() {
  const wide = usePageMediaQuery("up", "xl");
  const groups = visibleGroups(useRouteLoaderData(routeIds.main));
  // /settings/<path>: the open section, none on /settings itself
  const path = useLocation().pathname.split("/")[2];
  const section = SETTINGS_SECTIONS.find((entry) => entry.path === path);

  if (!section) {
    if (wide) return <Navigate to={SETTINGS_SECTIONS[0].path} replace />;
    return (
      <>
        <Title>Settings</Title>
        <SettingsNav groups={groups} descriptions />
      </>
    );
  }

  if (wide) {
    return (
      <Box sx={{ display: "flex", gap: 3, alignItems: "flex-start" }}>
        {/* The page's height (less the top bar and MainLayout's padding),
            with a divider, so the list reads as a sidebar */}
        <Box
          sx={{
            width: 250,
            flex: "none",
            position: "sticky",
            top: 80,
            minHeight: "calc(100dvh - 104px)",
            borderRight: 1,
            borderColor: "divider",
            pr: 1,
          }}
        >
          <SettingsNav groups={groups} current={section.path} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box sx={{ mb: 2 }}>
            <Title>{section.title}</Title>
          </Box>
          <Outlet />
        </Box>
      </Box>
    );
  }

  return (
    <>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 2, ml: -1 }}>
        <IconButton component={Link} nativeButton={false} to="/settings" aria-label="Back to Settings">
          <ArrowBack />
        </IconButton>
        <Title>{section.title}</Title>
      </Stack>
      <Outlet />
    </>
  );
}
