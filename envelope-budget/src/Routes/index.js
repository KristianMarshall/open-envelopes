import MainLayout from "../Components/MainLayout/MainLayout";
// Pages
import Error from "../Pages/Error/Error";
import Testing, { loader as testingLoader } from "../Pages/Testing/Testing";
import Dashboard, {
  loader as dashboardLoader,
} from "../Pages/Dashboard/Dashboard";
import Transactions, {
  loader as transactionsLoader,
} from "../Pages/Transactions/Transactions";
import AccountReports, {
  loader as accountReportsLoader,
} from "../Pages/AccountReports/AccountReports";
import CatTransfer, {
  loader as catTranLoader,
} from "../Pages/CatTransfer/CatTransfer";

// Icons
import {
  Home,
  BugReport,
  CurrencyExchange,
  ForwardToInbox,
  BarChart,
} from "@mui/icons-material";

const routes = {
  root: "/",
  Testing: "testing",
  Dashboard: "/",
  Transactions: "transactions",
  catTran: "envelope-transfer",
  accountReports: "reports/account",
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
        errorElement: <Error />,
        element: <Testing />,
      },
      {
        index: true,
        //path: routes.Dashboard,
        loader: dashboardLoader,
        errorElement: <Error />,
        element: <Dashboard />,
      },
      {
        path: routes.Transactions,
        loader: transactionsLoader,
        errorElement: <Error />,
        element: <Transactions />,
      },
      {
        path: routes.catTran,
        loader: catTranLoader,
        errorElement: <Error />,
        element: <CatTransfer />,
      },
      {
        path: routes.accountReports,
        loader: accountReportsLoader,
        errorElement: <Error />,
        element: <AccountReports />,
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
  {
    name: "Account Reports",
    path: routes.accountReports,
    icon: <BarChart />,
  },
];
