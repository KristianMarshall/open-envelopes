import { useEffect, useRef } from "react";

const baseUrl = import.meta.env.VITE_APP_BACKEND_URL || window.location.origin;
const port = import.meta.env.VITE_APP_BACKEND_PORT;

export default function useConnectSSEvents() {
  let eventSource = useRef(null);
  let eventCallbacks = useRef([]);

  useEffect(() => {
    const _url = new URL("/api/events", baseUrl);

    if (port) {
      _url.port = port;
    }

    if (eventSource.current === null || eventSource.current?.readyState === 2) {
      eventSource.current = new EventSource(_url.toString(), {
        withCredentials: true,
      });

      eventSource.current.onmessage = (event) => {
        const data = JSON.parse(event.data);
        //For every event, call all the callbacks with the events data
        eventCallbacks.current.forEach((callback) => callback(data));
      };

      eventSource.current.onerror = (event) => {
        console.error("EventSource failed:", event);
      };
    }
    return () => {
      eventSource.current.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return eventCallbacks;
}
