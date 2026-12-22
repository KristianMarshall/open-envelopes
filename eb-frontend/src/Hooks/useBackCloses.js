// The browser's (a phone's) back button closes a dialog instead of leaving the
// page. While mounted, the dialog has its own history entry: a copy of the
// current one (so React Router still sees its own state) with a marker. Call it
// from a component that is mounted only while its dialog is open.
import { useEffect, useRef } from "react";

export default function useBackCloses(onClose) {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    // Pushed a moment after mounting: React's Strict Mode mounts, unmounts
    // and mounts again in development, and the back() of that unmount would
    // otherwise land after the second push and close the dialog
    let pushed = false;
    const timer = setTimeout(() => {
      window.history.pushState(
        { ...window.history.state, rowEditDialog: true },
        "",
      );
      pushed = true;
    });
    const onPopState = () => {
      if (!pushed || window.history.state?.rowEditDialog) return;
      pushed = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", onPopState);
      // Closed another way (Cancel, Save, Delete): drop the dialog's entry
      if (pushed && window.history.state?.rowEditDialog) window.history.back();
    };
  }, []);
}
