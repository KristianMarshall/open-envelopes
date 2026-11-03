// Sets the MUI X license key (Premium only); keep it before the app's imports
// import "#mui-x/license";
import React from "react";
import ReactDOM from "react-dom/client";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { LicenseInfo } from "@mui/x-license-pro";
import { mainRoutes } from "./Routes";

import { md5 } from "@mui/x-license-pro/encoding/md5";
import { LICENSE_SCOPES } from "@mui/x-license-pro/utils/licenseScope";
import { LICENSING_MODELS } from "@mui/x-license-pro/utils/licensingModel";

let orderNumber = "";
let expiryTimestamp = Date.now(); // Expiry is based on when the package was created, ignored if perpetual license
let scope = LICENSE_SCOPES[1]; // 'pro' or 'premium'
let licensingModel = LICENSING_MODELS[0]; // 'perpetual', 'subscription'
let licenseInfo = `O=${orderNumber},E=${expiryTimestamp},S=${scope},LM=${licensingModel},KV=2`;

LicenseInfo.setLicenseKey(md5(btoa(licenseInfo)) + btoa(licenseInfo));

const router = createBrowserRouter(mainRoutes);

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RouterProvider router={router} />
  </React.StrictMode>,
);
