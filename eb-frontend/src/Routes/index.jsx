import { routes, routeIds } from "./routes";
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

// A grid that keeps its own rows loads them on a parent route with this as
// its shouldRevalidate: the rows are fetched when the page is opened, and a
// revalidation (after every save and SSE event) only re-runs the child
// route's lookups and the sidebar's balances. React Router still runs the
// loader when the route has no data yet, e.g. after signing in again.
const keepRows = () => false;

export const mainRoutes = [
  {
    path: routes.login,
    errorElement: <Error />,
    HydrateFallback: LoadingSpinner,
    element: <Login />,
  },
  {
    path: routes.link,
    errorElement: <Error />,
    HydrateFallback: LoadingSpinner,
    async lazy() {
      const module = await import("../Pages/PasskeyLink");
      return { Component: module.default };
    },
  },
  {
    path: routes.root,
    id: routeIds.main,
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
            // The grid's rows; the page and its lookups are the child route
            id: routeIds.transactionRows,
            path: routes.Transactions,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Transactions");
              return { loader: module.rowsLoader, shouldRevalidate: keepRows };
            },
            children: [
              {
                index: true,
                errorElement: <Error />,
                async lazy() {
                  const module = await import("../Pages/Transactions");
                  return { Component: module.default, loader: module.loader };
                },
              },
            ],
          },
          {
            id: routeIds.catTransferRows,
            path: routes.catTran,
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/CatTransfer");
              return { loader: module.rowsLoader, shouldRevalidate: keepRows };
            },
            children: [
              {
                index: true,
                errorElement: <Error />,
                async lazy() {
                  const module = await import("../Pages/CatTransfer");
                  return { Component: module.default, loader: module.loader };
                },
              },
            ],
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
        path: routes.portfolio,
        errorElement: <Error />,
        async lazy() {
          const module = await import("../Pages/Portfolio");
          return {
            Component: module.default,
            loader: module.loader,
            shouldRevalidate: module.shouldRevalidate,
            HydrateFallback: module.PortfolioLoading,
          };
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
            path: "users",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.UserSettings,
                loader: module.usersLoader,
              };
            },
          },
          {
            path: "assistant",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.AssistantSettings,
                loader: module.assistantLoader,
              };
            },
          },
          {
            path: "connected-apps",
            errorElement: <Error />,
            async lazy() {
              const module = await import("../Pages/Settings");
              return {
                Component: module.ConnectedApps,
                loader: module.connectedAppsLoader,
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
        // The consent screen of the MCP server's OAuth flow
        path: routes.connect,
        errorElement: <Error />,
        async lazy() {
          const module = await import("../Pages/Connect");
          return { Component: module.default, loader: module.loader };
        },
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
