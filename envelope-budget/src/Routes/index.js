import Error from "../Pages/Error/Error";
import Testing from "../Pages/Testing/Testing";
import Dashboard from "../Pages/Dashboard/Dashboard";
import MainLayout from "../Components/MainLayout/MainLayout";
import {
  Home,
  BugReport,
  CurrencyExchange,
  ForwardToInbox,
} from "@mui/icons-material";

const routes = {
  root: "/",
  Testing: "testing",
  Dashboard: "/",
  Transactions: "transactions",
  catTran: "category-transfer",
};

export const mainRoutes = [
  {
    path: "/",
    element: <MainLayout />,
    errorElement: <Error />,
    children: [
      {
        path: routes.Testing,
        element: <Testing />,
      },
      {
        index: true,
        //path: routes.Dashboard,
        element: <Dashboard />,
      },
      {
        path: routes.Transactions,
        element: <Dashboard />,
      },
      {
        path: routes.catTran,
        element: <Dashboard />,
      },
    ],
  },
];

export const sidebarRoutes = [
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
];

//module.exports = { mainRoutes };
