// MainLayout's notice while the live updates' stream has been down for a
// while (docs/features/server-unreachable.md, phase 3): the server is likely gone,
// so saves will fail until it's back. It sits at the top of the page and
// stays under the top bar as the page scrolls; it goes when the stream
// reopens.
import { Alert } from "@mui/material";
import useOnline from "../../Hooks/useOnline";

export default function StreamDownNotice() {
  const online = useOnline();
  return (
    <Alert
      severity="warning"
      sx={{
        position: "sticky",
        top: { xs: 64, sm: 72 },
        zIndex: (theme) => theme.zIndex.appBar - 1,
        mb: 2,
      }}
    >
      {online
        ? "Can't reach the server. Changes won't save until it's back."
        : "This device is offline. Changes won't save until it's back online."}
    </Alert>
  );
}
