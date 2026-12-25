// Settings' sections, in groups: the one list the routes (Routes/index.jsx),
// the desktop's side list and the phone's list (Layout/SettingsLayout.jsx)
// are made from. To add a section: its page in this folder (exported from
// index.js), an entry here, and a line in the backend's SETTINGS_SECTIONS
// (eb-backend/Assistant/pageContext.js; a backend test checks it).
import {
  AccountBalance,
  Backup,
  Link as LinkIcon,
  Palette,
  People,
  StackedBarChart,
  SmartToy,
  Storefront,
  Tune,
} from "@mui/icons-material";

// Loads a section's page and loader with the rest of Settings, on first use
const lazySection = (component, loader) => async () => {
  const module = await import("./index.js");
  return { Component: module[component], ...(loader && { loader: module[loader] }) };
};

export const SETTINGS_GROUPS = [
  {
    title: "Budget",
    sections: [
      {
        path: "budget",
        title: "Budget Config",
        description: "Envelopes, groups and your pay",
        Icon: Tune,
        lazy: lazySection("BudgetSettings", "loader"),
      },
      {
        path: "accounts",
        title: "Accounts",
        description: "Budget and investment accounts",
        Icon: AccountBalance,
        lazy: lazySection("AccountSettings", "accountLoader"),
      },
      {
        path: "vendors",
        title: "Vendors",
        description: "Who you pay",
        Icon: Storefront,
        lazy: lazySection("VendorSettings", "vendorLoader"),
      },
      {
        path: "net-worth",
        title: "Net Worth",
        description: "What you own and owe",
        Icon: StackedBarChart,
        lazy: lazySection("NetWorthItemsSettings", "netWorthItemsLoader"),
      },
    ],
  },
  {
    title: "Household",
    sections: [
      {
        path: "users",
        title: "Users and passkeys",
        description: "Who shares the budget, invite links",
        Icon: People,
        lazy: lazySection("UserSettings", "usersLoader"),
      },
      {
        path: "connected-apps",
        title: "Connected apps",
        description: "Claude and other apps using the budget",
        Icon: LinkIcon,
        lazy: lazySection("ConnectedApps", "connectedAppsLoader"),
        // Only while the MCP server is on (MCP_ENABLED)
        show: ({ mcpEnabled }) => mcpEnabled,
      },
    ],
  },
  {
    title: "This app",
    sections: [
      {
        path: "assistant",
        title: "Assistant",
        description: "Models, approvals and memory",
        Icon: SmartToy,
        lazy: lazySection("AssistantSettings", "assistantLoader"),
      },
      {
        path: "display",
        title: "Display and updates",
        description: "Theme, row height and updates",
        Icon: Palette,
        lazy: lazySection("DisplaySettings", "displayLoader"),
      },
      {
        path: "backups",
        title: "Backups",
        description: "The passphrase, and copies of the server's backups",
        Icon: Backup,
        lazy: lazySection("BackupSettings", "backupsLoader"),
      },
    ],
  },
];

export const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap((group) => group.sections);

/** The groups with only the sections shown, for the main layout loader's data */
export const visibleGroups = (mainData) =>
  SETTINGS_GROUPS.map((group) => ({
    ...group,
    sections: group.sections.filter((section) => section.show?.(mainData) ?? true),
  })).filter((group) => group.sections.length > 0);
