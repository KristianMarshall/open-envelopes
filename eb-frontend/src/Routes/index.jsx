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

const BudgetSettings = () =>
  import("../Pages/Settings").then((module) => module.BudgetSettings);
const AccountSettings = () =>
  import("../Pages/Settings").then((module) => module.AccountSettings);
const VendorSettings = () =>
  import("../Pages/Settings").then((module) => module.VendorSettings);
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
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <Dashboard />
              </React.Suspense>
            ),
          },
          {
            path: routes.Transactions,
            loader: asyncResolver(transactionsLoader),
            errorElement: <Error />,
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <Transactions />
              </React.Suspense>
            ),
          },
          {
            path: routes.catTran,
            loader: catTranLoader,
            errorElement: <Error />,
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <CatTransfer />
              </React.Suspense>
            ),
          },
        ],
      },
      {
        path: routes.NetWorth,
        loader: netWorthLoader,
        errorElement: <Error />,
        element: (
          <React.Suspense fallback={<div>Loading...</div>}>
            <NetWorth />
          </React.Suspense>
        ),
      },
      {
        path: routes.accountReports,
        loader: accountReportsLoader,
        errorElement: <Error />,
        element: (
          <React.Suspense fallback={<div>Loading...</div>}>
            <AccountReports />
          </React.Suspense>
        ),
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
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <BudgetSettings />
              </React.Suspense>
            ),
          },
          {
            path: "accounts",
            loader: accountLoader,
            errorElement: <Error />,
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <AccountSettings />
              </React.Suspense>
            ),
          },
          {
            path: "vendors",
            errorElement: <Error />,
            loader: vendorLoader,
            element: (
              <React.Suspense fallback={<div>Loading...</div>}>
                <VendorSettings />
              </React.Suspense>
            ),
          },
        ],
      },
    ],
  },
];
