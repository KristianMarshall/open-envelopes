// Icons
import {
  Home,
  CurrencyExchange,
  ForwardToInbox,
  BarChart,
  CalendarMonth,
  DonutLarge,
  Settings,
  StackedBarChart,
  TrendingUp,
} from "@mui/icons-material";

const routes = {
  root: "/",
  NetWorth: "networth",
  portfolio: "portfolio",
  Dashboard: "/",
  Transactions: "/transactions",
  catTran: "/envelope-transfer",
  bills: "/bills",
  spending: "reports/spending",
  accountReports: "reports/account",
  settings: "settings",
  login: "/login",
  // An invite or reset link from Settings > Users (the token is the fragment)
  link: "/link",
  // Saying yes to "Sign in with another device" (the request is the fragment)
  approve: "/approve",
  // The store app's sign-in, in the phone's browser and in its web view
  appSignIn: "/app-sign-in",
  connect: "/connect/:uid",
};

// IDs of routes whose loader data is read with useRouteLoaderData()
const routeIds = {
  main: "main",
  transactionRows: "transactionRows",
  catTransferRows: "catTransferRows",
  catTransfer: "catTransfer",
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
    name: "Calendar",
    path: routes.bills,
    icon: <CalendarMonth />,
  },
  {
    name: "Spending",
    path: routes.spending,
    icon: <DonutLarge />,
    // A line above it sets its group apart
    startsGroup: true,
  },
  {
    name: "Account Reports",
    path: routes.accountReports,
    icon: <BarChart />,
  },
  {
    name: "Net Worth",
    path: routes.NetWorth,
    icon: <StackedBarChart sx={{ transform: "scaleX(-1)" }} />,
    // A line above it sets its group apart
    startsGroup: true,
  },
  {
    name: "Portfolio",
    path: routes.portfolio,
    icon: <TrendingUp />,
    // Only once an investment account exists (Settings > Accounts)
    needsInvestments: true,
  },
  {
    name: "Settings",
    path: routes.settings,
    icon: <Settings />,
    location: "bottom",
  },
];

export { routes, routeIds, sidebarRoutes };
