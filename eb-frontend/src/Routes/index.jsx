/* eslint-disable react-refresh/only-export-components */
import { lazy } from "react";
//Layouts
import { MainLayout, loader as mainLayoutLoader } from "../Layout";
import RightSidebarLayout, {
  loader as rightSidebarLoader,
} from "../Layout/RightSidebarLayout";
import SettingsLayout from "../Layout/SettingsLayout";
// Pages
import Error from "../Pages/Error/Error";

const NetWorth = lazy(() => import("../Pages/NetWorth"));
const netWorthLoader = (request) =>
  import("../Pages/NetWorth").then((module) => module.loader(request));

const Dashboard = lazy(() => import("../Pages/Dashboard"));
const dashboardLoader = (request) =>
  import("../Pages/Dashboard").then((module) => module.loader(request));

const Transactions = lazy(() => import("../Pages/Transactions"));
const transactionsLoader = (request) =>
  import("../Pages/Transactions").then((module) => module.loader(request));

const AccountReports = lazy(() => import("../Pages/AccountReports"));
const accountReportsLoader = (request) =>
  import("../Pages/AccountReports").then((module) => module.loader(request));

const CatTransfer = lazy(() => import("../Pages/CatTransfer"));
const catTranLoader = (request) =>
  import("../Pages/CatTransfer").then((module) => module.loader(request));

const BudgetSettings = lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.BudgetSettings,
  }))
);
const AccountSettings = lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.AccountSettings,
  }))
);
const VendorSettings = lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.VendorSettings,
  }))
);
const budgetSettingsLoader = (request) =>
  import("../Pages/Settings").then((module) => module.loader(request));
const accountLoader = (request) =>
  import("../Pages/Settings").then((module) => module.accountLoader(request));
const vendorLoader = (request) =>
  import("../Pages/Settings").then((module) => module.vendorLoader(request));

import { routes } from "./routes";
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
