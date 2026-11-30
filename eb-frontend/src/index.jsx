// Sets the MUI X license key (Premium only); keep it before the app's imports
import "#mui-x/license";
import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";

import { mainRoutes } from "./Routes";
// Registers the undo resources, which must exist before a step runs
import "./Undo/resources";
// Registers the service worker, on every page (the sign-in link's too)
import "./serviceWorker";
// Keeps the browser's install prompt, which comes once and early, for the
// getting-started checklist's Install button
import "./Components/GettingStarted/installPrompt";

const router = createBrowserRouter(mainRoutes);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
