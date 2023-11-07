import Error from "../Pages/Error/Error";
import Testing, { loader as testingLoader } from "../Pages/Testing/Testing";
import Dashboard, {
  loader as dashboardLoader,
} from "../Pages/Dashboard/Dashboard";
import Transactions, {
  loader as transactionsLoader,
} from "../Pages/Transactions/Transactions";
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
        loader: testingLoader,
        element: <Testing />,
      },
      {
        index: true,
        //path: routes.Dashboard,
        loader: dashboardLoader,
        element: <Dashboard />,
      },
      {
        path: routes.Transactions,
        loader: transactionsLoader,
        element: <Transactions />,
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
