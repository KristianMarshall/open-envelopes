//Layouts
import { MainLayout, loader as mainLayoutLoader } from "../Layout";
import RightSidebarLayout, {
  loader as rightSidebarLoader,
} from "../Layout/RightSidebarLayout";
import SettingsLayout from "../Layout/SettingsLayout";
// Pages
import Error from "../Pages/Error/Error";
import NetWorth, { loader as netWorthLoader } from "../Pages/NetWorth";
import Dashboard, { loader as dashboardLoader } from "../Pages/Dashboard";
import Transactions, {
  loader as transactionsLoader,
} from "../Pages/Transactions";
import AccountReports, {
  loader as accountReportsLoader,
} from "../Pages/AccountReports";
import CatTransfer, { loader as catTranLoader } from "../Pages/CatTransfer";
import { routes } from "./routes";
import {
  BudgetSettings,
  AccountSettings,
  VendorSettings,
  loader as budgetSettingsLoader,
  accountLoader,
  vendorLoader,
} from "../Pages/Settings";
import { Login } from "../Pages/Login";

export const mainRoutes = [
  {
    path: routes.login,
    errorElement: <Error />,
    element: <Login />,
  },
  {
    path: routes.root,
    element: <MainLayout />,
    errorElement: <Error />,
    loader: mainLayoutLoader,
    children: [
      {
        loader: rightSidebarLoader,
        errorElement: <Error />,
        element: <RightSidebarLayout />,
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
        path: routes.NetWorth,
        loader: netWorthLoader,
        errorElement: <Error />,
        element: <NetWorth />,
      },
      {
        path: routes.accountReports,
        loader: accountReportsLoader,
        errorElement: <Error />,
        element: <AccountReports />,
      },
      {
        path: routes.settings,
        errorElement: <Error />,
        element: <SettingsLayout />,
        children: [
          {
            index: true,
            loader: budgetSettingsLoader,
            errorElement: <Error />,
            element: <BudgetSettings />,
          },
          {
            path: "accounts",
            loader: accountLoader,
            errorElement: <Error />,
            element: <AccountSettings />,
          },
          {
            path: "vendors",
            errorElement: <Error />,
            loader: vendorLoader,
            element: <VendorSettings />,
          },
        ],
      },
    ],
  },
];
