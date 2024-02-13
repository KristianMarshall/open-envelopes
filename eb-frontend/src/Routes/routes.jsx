// Icons
import {
  Home,
  BugReport,
  CurrencyExchange,
  ForwardToInbox,
  BarChart,
  Settings,
} from "@mui/icons-material";

const routes = {
  root: "/",
  Testing: "testing",
  Dashboard: "/",
  Transactions: "/transactions",
  catTran: "/envelope-transfer",
  accountReports: "reports/account",
  settings: "settings",
  login: "/login",
};

const sidebarRoutes = [
  {
    name: "Dashboard",
    path: routes.Dashboard,
    icon: <Home />,
  },
  {
    name: "Transactions",
    path: routes.Transactions,
    icon: <CurrencyExchange />,
  },
  {
    name: "Envelope Transfer",
    path: routes.catTran,
    icon: <ForwardToInbox />,
  },
  {
    name: "Testing",
    path: routes.Testing,
    icon: <BugReport />,
  },
  {
    name: "Account Reports",
    path: routes.accountReports,
    icon: <BarChart />,
  },
  {
    name: "Settings",
    path: routes.settings,
    icon: <Settings />,
    location: "bottom",
  },
];

export { routes, sidebarRoutes };
