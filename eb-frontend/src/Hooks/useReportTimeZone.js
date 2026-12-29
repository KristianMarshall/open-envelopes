// Reports the browser's time zone once when the install has none yet and an
// updater or backup service is reporting (the updater's night is in it).
// MainLayout calls it with the main loader's `updates` (GET /api/updates).
import { useEffect } from "react";
import { fetchWrapper } from "../utils/api";

// Once per page load
let timeZoneReported = false;

export default function useReportTimeZone(updates) {
  const needsTimeZone = updates?.timeZone === null && Boolean(updates.autoUpdate || updates.backup);

  useEffect(() => {
    if (!needsTimeZone || timeZoneReported) return;
    timeZoneReported = true;
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    fetchWrapper({ method: "PATCH", url: "updates", body: { timeZone } }).catch((error) =>
      console.warn(`Could not save the time zone: ${error.message}`),
    );
  }, [needsTimeZone]);
}
