import { useEffect } from "react";
import { syncCopies } from "./deviceCopies";

// A while after the app opens, brings this device's copies of the backups up
// to date (deviceCopies.js; at most every few hours). Mounted by MainLayout
// while someone is signed in; renders nothing. The wait keeps it out of the
// way of the page's own loading.
const START_AFTER_MS = 10_000;

export default function DeviceCopiesCheck() {
  useEffect(() => {
    const timer = setTimeout(() => {
      syncCopies().catch((error) => console.warn("This device's backup copies weren't updated:", error));
    }, START_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return null;
}
