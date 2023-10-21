import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter, RouterProvider } from "react-router-dom";

import "./index.css";
import Sidebar from "./Components/Sidebar";
import Error from "./Pages/Error/Error";
import Testing from "./Pages/Testing/Testing";

const router = createBrowserRouter([
  {
    path: "/",
    element: <Sidebar />,
    errorElement: <Error />,
    children: [
      {
        path: "contacts/:contactId",
        element: <Testing />,
      },
    ],
  },
]);

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>
);
