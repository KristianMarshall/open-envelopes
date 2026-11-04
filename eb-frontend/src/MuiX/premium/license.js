import { LicenseInfo } from "@mui/x-license-pro";

// Must run before the first Premium component renders, so src/index.jsx
// imports this module first. Without a key Premium still works, but its
// components show a watermark and log an error to the console.
// https://mui.com/x/introduction/licensing/
const licenseKey = import.meta.env.VITE_MUI_LICENSE_KEY;
if (licenseKey) LicenseInfo.setLicenseKey(licenseKey);
