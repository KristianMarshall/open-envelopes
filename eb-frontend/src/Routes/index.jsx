import { routes, routeIds } from "./routes";
import { Login } from "../Pages/Login";
//Layouts
import { MainLayout, loader as mainLayoutLoader } from "../Layout";
import RightSidebarLayout, {
  loader as rightSidebarLoader,
} from "../Layout/RightSidebarLayout";
import SettingsLayout from "../Layout/SettingsLayout";
import { SETTINGS_SECTIONS } from "../Pages/Settings/sections";
// Pages
import Error from "../Pages/Error/Error";
import PortfolioLoading from "../Pages/Portfolio/PortfolioLoading";
import LoadingSpinner from "../Components/LoadingSpinner/LoadingSpinner";

// A grid that keeps its own rows loads them on a parent route with this as
// its shouldRevalidate: the rows are fetched when the page is opened, and a
// revalidation (after every save and SSE event) only re-runs the child
// route's lookups and the sidebar's balances. React Router still runs the
// loader when the route has no data yet, e.g. after signing in again.
const keepRows = () => false;

// Every route with a `lazy` needs its own HydrateFallback. Without one, React
// Router 8.5 leaves a route whose code failed to load out of the page, and its
// errorElement with it, so the page is blank.
export const mainRoutes = [
  {
    path: routes.login,
    errorElement: <Error root />,
    HydrateFallback: LoadingSpinner,
    element: <Login />,
  },
  {
    path: routes.link,
    errorElement: <Error root />,
    HydrateFallback: LoadingSpinner,
    async lazy() {
      const module = await import("../Pages/PasskeyLink");
      return { Component: module.default };
    },
  },
  {
    path: routes.approve,
    errorElement: <Error root />,
    HydrateFallback: LoadingSpinner,
    async lazy() {
      const module = await import("../Pages/ApproveSignIn");
      return { Component: module.default };
    },
  },
  {
    path: routes.appSignIn,
    errorElement: <Error root />,
    HydrateFallback: LoadingSpinner,
    async lazy() {
      const module = await import("../Pages/AppSignIn");
      return { Component: module.default };
    },
  },
  {
    path: routes.root,
    id: routeIds.main,
    element: <MainLayout />,
    errorElement: <Error root />,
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
            HydrateFallback: LoadingSpinner,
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
            HydrateFallback: LoadingSpinner,
            async lazy() {
              const module = await import("../Pages/Transactions");
              return { loader: module.rowsLoader, shouldRevalidate: keepRows };
            },
            children: [
              {
                index: true,
                errorElement: <Error />,
                HydrateFallback: LoadingSpinner,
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
            HydrateFallback: LoadingSpinner,
            async lazy() {
              const module = await import("../Pages/CatTransfer");
              return { loader: module.rowsLoader, shouldRevalidate: keepRows };
            },
            children: [
              {
                id: routeIds.catTransfer,
                index: true,
                errorElement: <Error />,
                HydrateFallback: LoadingSpinner,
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
        path: routes.bills,
        errorElement: <Error />,
        HydrateFallback: LoadingSpinner,
        async lazy() {
          const module = await import("../Pages/BillCalendar");
          return { Component: module.default, loader: module.loader };
        },
      },
      {
        path: routes.NetWorth,
        errorElement: <Error />,
        HydrateFallback: LoadingSpinner,
        async lazy() {
          const module = await import("../Pages/NetWorth");
          return { Component: module.default, loader: module.loader };
        },
      },
      {
        path: routes.portfolio,
        errorElement: <Error />,
        HydrateFallback: PortfolioLoading,
        async lazy() {
          const module = await import("../Pages/Portfolio");
          return {
            Component: module.default,
            loader: module.loader,
            shouldRevalidate: module.shouldRevalidate,
          };
        },
      },
      {
        path: routes.spending,
        errorElement: <Error />,
        HydrateFallback: LoadingSpinner,
        async lazy() {
          const module = await import("../Pages/Spending");
          return {
            Component: module.default,
            loader: module.loader,
            shouldRevalidate: module.shouldRevalidate,
          };
        },
      },
      {
        path: routes.accountReports,
        errorElement: <Error />,
        HydrateFallback: LoadingSpinner,
        async lazy() {
          const module = await import("../Pages/AccountReports");
          return { Component: module.default, loader: module.loader };
        },
      },
      {
        path: routes.settings,
        errorElement: <Error />,
        element: <SettingsLayout />,
        // The page's full width (MainLayout), so the list of sections sits
        // beside the app's sidebar instead of in a centered box
        handle: { fullWidth: true },
        // One route per section of Pages/Settings/sections.jsx; /settings
        // itself is the list (or Budget Config on a wide page)
        children: SETTINGS_SECTIONS.map(({ path, lazy }) => ({
          path,
          lazy,
          errorElement: <Error />,
          HydrateFallback: LoadingSpinner,
        })),
      },
      {
        // The consent screen of the MCP server's OAuth flow
        path: routes.connect,
        errorElement: <Error />,
        HydrateFallback: LoadingSpinner,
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
