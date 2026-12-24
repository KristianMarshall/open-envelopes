// The browser's (a phone's) back button closes a dialog instead of leaving the
// page. While mounted, the dialog has its own history entry: a copy of the
// current one (so React Router still sees its own state) with how many dialogs
// are open, so with one over another each step back closes the top one. Call it
// from a component that is mounted only while its dialog is open.
import { useEffect, useRef } from "react";

/**
 * Runs `open`, which opens a dialog, once the one that is closing now has
 * dropped its history entry. That step back comes a moment after the dialog is
 * gone, and would close the new one. Call it before the first one unmounts.
 */
export function afterDialogCloses(open) {
  if (window.history.state?.rowEditDialog)
    window.addEventListener("popstate", open, { once: true });
  // Closed with the back button: the step back has been made
  else open();
}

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
    let depth;
    const depthNow = () => window.history.state?.rowEditDialog ?? 0;
    const timer = setTimeout(() => {
      depth = depthNow() + 1;
      window.history.pushState(
        { ...window.history.state, rowEditDialog: depth },
        "",
      );
      pushed = true;
    });
    const onPopState = () => {
      if (!pushed || depthNow() >= depth) return;
      pushed = false;
      onCloseRef.current();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("popstate", onPopState);
      // Closed another way (Cancel, Save, Delete): drop the dialog's entry
      if (pushed && depthNow() >= depth) window.history.back();
    };
  }, []);
}
