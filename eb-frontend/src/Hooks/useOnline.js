import { useSyncExternalStore } from "react";

// Whether the browser says this device is online (navigator.onLine), kept
// current by its online and offline events. "Online" only means a network is
// there, not that the server answers.

const subscribe = (onChange) => {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
};

export default function useOnline() {
  return useSyncExternalStore(subscribe, () => navigator.onLine);
}
