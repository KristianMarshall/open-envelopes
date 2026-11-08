import { routes } from "./routes";
import { Login } from "../Pages/Login";
//Layouts
import { MainLayout, loader as mainLayoutLoader } from "../Layout";
import RightSidebarLayout, {
  loader as rightSidebarLoader,
} from "../Layout/RightSidebarLayout";
import SettingsLayout from "../Layout/SettingsLayout";
// Pages
import Error from "../Pages/Error/Error";
import LoadingSpinner from "../Components/LoadingSpinner/LoadingSpinner";

export const mainRoutes = [
  {
    path: routes.login,
    errorElement: <Error />,
    HydrateFallback: LoadingSpinner,
    element: <Login />,
  },
  {
    path: routes.root,
    element: <MainLayout />,
    errorElement: <Error />,
    // Shown while the initial loaders run (was RouterProvider fallbackElement)
    HydrateFallback: LoadingSpinner,
    loader: mainLayoutLoader,
    children: [
      {
        id: "sidebar",
        loader: rightSidebarLoader,
        errorElement: <Error />,
        element: <RightSidebarLayout />,
        children: [
          {
            index: true,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Dashboard");
              return { Component: module.default, loader: module.loader };
            },
          },
          {
            path: routes.Transactions,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Transactions");
              return { Component: module.default, loader: module.loader };
            },
          },
          {
            path: routes.catTran,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/CatTransfer");
              return { Component: module.default, loader: module.loader };
            },
          },
        ],
      },
      {
        path: routes.NetWorth,
        errorElement: <Error />,
        async lazy() {
          const module = await import("../Pages/NetWorth");
          return { Component: module.default, loader: module.loader };
        },
      },
      {
        path: routes.accountReports,
        errorElement: <Error />,
        async lazy() {
          const module = await import("../Pages/AccountReports");
          return { Component: module.default, loader: module.loader };
        },
      },
      {
        path: routes.settings,
        errorElement: <Error />,
        element: <SettingsLayout />,
        children: [
          {
            index: true,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.BudgetSettings,
                loader: module.loader,
              };
            },
          },
          {
            path: "accounts",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.AccountSettings,
                loader: module.accountLoader,
              };
            },
          },
          {
            path: "vendors",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.VendorSettings,
                loader: module.vendorLoader,
              };
            },
          },
          {
            path: "display",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return { Component: module.DisplaySettings };
            },
          },
        ],
      },
      {
        // Unknown URLs render the error page inside the layout
        path: "*",
        errorElement: <Error />,
        loader: () => {
          throw new Response("Not Found", {
            status: 404,
            statusText: "Not Found",
          });
        },
      },
    ],
  },
];
