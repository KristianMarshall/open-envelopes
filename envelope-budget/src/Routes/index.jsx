import MainLayout from "../Layout/MainLayout";
import AccountBalanceLayout, {
  loader as accountBalanceLoader,
} from "../Layout/AccountBalanceLayout";
// Pages
import Error from "../Pages/Error/Error";
import Testing, { loader as testingLoader } from "../Pages/Testing";
import Dashboard, { loader as dashboardLoader } from "../Pages/Dashboard";
import Transactions, {
  loader as transactionsLoader,
} from "../Pages/Transactions";
import AccountReports, {
  loader as accountReportsLoader,
} from "../Pages/AccountReports";
import CatTransfer, { loader as catTranLoader } from "../Pages/CatTransfer";
import { routes } from "./routes";
import Settings, { loader as settingsLoader } from "../Pages/Settings";

export const mainRoutes = [
  {
    path: "/",
    element: <MainLayout />,
    errorElement: <Error />,
    children: [
      {
        loader: accountBalanceLoader,
        errorElement: <Error />,
        element: <AccountBalanceLayout />,
        children: [
          {
            index: true,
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
        ],
      },
      {
        path: routes.Testing,
        loader: testingLoader,
        errorElement: <Error />,
        element: <Testing />,
      },
      {
        path: routes.accountReports,
        loader: accountReportsLoader,
        errorElement: <Error />,
        element: <AccountReports />,
      },
      {
        path: routes.settings,
        loader: settingsLoader,
        errorElement: <Error />,
        element: <Settings />,
      },
    ],
  },
];
