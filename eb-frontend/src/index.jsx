import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { mainRoutes } from "./Routes";
import LoadingSpinner from "./Components/LoadingSpinner/LoadingSpinner";

const router = createBrowserRouter(mainRoutes);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterProvider router={router} fallbackElement={<LoadingSpinner />} />
  </React.StrictMode>
);
