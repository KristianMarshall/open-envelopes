import React from "react";
//Layouts
import { MainLayout, loader as mainLayoutLoader } from "../Layout";
import RightSidebarLayout, {
  loader as rightSidebarLoader,
} from "../Layout/RightSidebarLayout";
import SettingsLayout from "../Layout/SettingsLayout";
// Pages
import Error from "../Pages/Error/Error";

const NetWorth = React.lazy(() => import("../Pages/NetWorth"));
const netWorthLoader = () =>
  import("../Pages/NetWorth").then((module) => module.loader);

const Dashboard = React.lazy(() => import("../Pages/Dashboard"));
const dashboardLoader = () =>
  import("../Pages/Dashboard").then((module) => module.loader);

const Transactions = React.lazy(() => import("../Pages/Transactions"));
const transactionsLoader = () =>
  import("../Pages/Transactions").then((module) => module.loader);

const AccountReports = React.lazy(() => import("../Pages/AccountReports"));
const accountReportsLoader = () =>
  import("../Pages/AccountReports").then((module) => module.loader);

const CatTransfer = React.lazy(() => import("../Pages/CatTransfer"));
const catTranLoader = () =>
  import("../Pages/CatTransfer").then((module) => module.loader);

const BudgetSettings = React.lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.BudgetSettings,
  }))
);
const AccountSettings = React.lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.AccountSettings,
  }))
);
const VendorSettings = React.lazy(() =>
  import("../Pages/Settings").then((module) => ({
    default: module.VendorSettings,
  }))
);
const budgetSettingsLoader = () =>
  import("../Pages/Settings").then((module) => module.loader);
const accountLoader = () =>
  import("../Pages/Settings").then((module) => module.accountLoader);
const vendorLoader = () =>
  import("../Pages/Settings").then((module) => module.vendorLoader);

import { routes } from "./routes";
import { Login } from "../Pages/Login";

function asyncResolver(loader) {
  return (request) => {
    return loader().then((res) => res(request));
  };
}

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
            loader: asyncResolver(dashboardLoader),
            errorElement: <Error />,
            element: <Dashboard />,
          },
          {
            path: routes.Transactions,
            loader: asyncResolver(transactionsLoader),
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
