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
import { isSampleBudget } from "../SampleBudget/sampleMode";

// A section's title takes a fixed height, which the frame gives its page as
// --page-header: a table sized to the window (StripedDataGrid) takes it off,
// so the page doesn't scroll by the title's height (nor by the sample
// budget's banner, --sample-banner from MainLayout)
const WIDE_HEADER = 48; // 32px title, 16px below it
const NARROW_HEADER = 56; // 40px back arrow and title, 16px below

const Title = ({ children }) => (
  <Typography variant="h5" component="h2">
    {children}
  </Typography>
);

export default function SettingsLayout() {
  const wide = usePageMediaQuery("up", "xl");
  // The sample budget lists only the Budget group: the others act on the
  // server or the household (their loaders are refused if typed as a URL)
  const groups = visibleGroups(useRouteLoaderData(routeIds.main)).filter(
    (group) => !isSampleBudget || group.title === "Budget",
  );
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
        {/* From the top bar to the window's bottom, with a divider, so the
            list reads as a sidebar: its margins reach over MainLayout's
            padding above and below the page (16px and 24px, wide), and most of
            the padding on its left, so it sits by the menu */}
        <Box
          sx={{
            width: 250,
            flex: "none",
            position: "sticky",
            top: 64,
            mt: -2,
            mb: -3,
            ml: -2,
            pt: 2,
            boxSizing: "border-box",
            height: "calc(100dvh - 64px)",
            overflowY: "auto",
            borderRight: 1,
            borderColor: "divider",
            pr: 1,
          }}
        >
          <SettingsNav groups={groups} current={section.path} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0, "--page-header": `calc(${WIDE_HEADER}px + var(--sample-banner, 0px))` }}>
          <Box sx={{ height: WIDE_HEADER - 16, mb: 2, display: "flex", alignItems: "center" }}>
            <Title>{section.title}</Title>
          </Box>
          <Outlet />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ "--page-header": `calc(${NARROW_HEADER}px + var(--sample-banner, 0px))` }}>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: "center", height: NARROW_HEADER - 16, mb: 2, ml: -1 }}
      >
        <IconButton component={Link} nativeButton={false} to="/settings" aria-label="Back to Settings">
          <ArrowBack />
        </IconButton>
        <Title>{section.title}</Title>
      </Stack>
      <Outlet />
    </Box>
  );
}
