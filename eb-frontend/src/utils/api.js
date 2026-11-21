import ApiError from "./ApiError";
import { tabId } from "./tabId";

const baseUrl = import.meta.env.VITE_APP_BACKEND_URL || window.location.origin;

const port = import.meta.env.VITE_APP_BACKEND_PORT;

// One place decides what a 401 means: the session is gone. MainLayout
// registers a handler that opens the sign-in dialog (and so closes the event
// stream). The sign-in and registration calls are exempt, since their 401s
// are answers to the form (wrong passkey, registration closed).
let signedOutHandler = null;

export const setSignedOutHandler = (handler) => {
  signedOutHandler = handler;
  return () => {
    if (signedOutHandler === handler) signedOutHandler = null;
  };
};

/** For a request that doesn't go through fetchWrapper (the assistant's stream): says the session is gone */
export const notifySignedOut = () => signedOutHandler?.();

/** The full URL of an API path, the way fetchWrapper builds it */
export const apiUrl = (url) => {
  const _url = new URL(url, baseUrl + "/api/");
  if (port) _url.port = port;
  return _url.toString();
};

const isAuthFormUrl = (url) => /^\/?(login|register)(\/|$)/.test(url);

export const fetchWrapper = async ({
  method = "GET",
  url,
  searchParams = {},
  body,
  additionalOptions,
  useApi = true,
}) => {
  const _url = new URL(url, useApi ? baseUrl + "/api/" : baseUrl);

  if (port) {
    _url.port = port;
  }

  for (const param in searchParams) {
    if (searchParams[param])
      _url.searchParams.append(param, searchParams[param]);
  }

  const options = {
    method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-tab-id": tabId,
    },
    body: body && JSON.stringify(body),
    credentials: "include",
    ...additionalOptions,
  };

  const response = await fetch(_url.toString(), options);

  let json = { error: "" };
  try {
    json = await response.json();
  } catch (error) {
    console.error(error);
  }

  if (!response.ok) {
    let message = `${response.status}: `;
    switch (response.status) {
      case 404:
        message += `${_url} - ${json.error}`;
        break;
      case 500:
      case 410:
      case 400:
        message += `${json.error}`;
        break;
      case 401:
        // The auth gate sends no message; passkey errors explain themselves
        message += json.error || "Unauthorized";
        break;
      default:
        break;
    }
    if (response.status === 401 && useApi && !isAuthFormUrl(url)) {
      signedOutHandler?.();
    }
    throw new ApiError(response.status, message, json.errorCode);
  }

  return json;
};
