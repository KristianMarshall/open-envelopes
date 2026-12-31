import packageInfo from "../../package.json";
import ApiError from "./ApiError";
import { tabId } from "./tabId";
import { UNREACHABLE, isUnreachableAnswer, unreachableText } from "./unreachable";
import { isSampleBudget, sampleRefusal } from "../SampleBudget/sampleMode";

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

/**
 * The full URL of an API path, the way fetchWrapper builds it. In the sample
 * budget it throws: everything that reaches the server without fetchWrapper
 * (the event stream, the assistant, downloads, raw fetches) builds its URL
 * here, so none of it can make a request.
 */
export const apiUrl = (url) => {
  if (isSampleBudget) throw sampleRefusal();
  const _url = new URL(url, baseUrl + "/api/");
  if (port) _url.port = port;
  return _url.toString();
};

/** The error for a request that never got the backend's answer (utils/unreachable.js) */
export const unreachableError = () =>
  new ApiError(0, unreachableText(globalThis.navigator?.onLine), UNREACHABLE);

/**
 * fetch, except that a request that got no answer at all (the server off, no
 * network) throws unreachableError instead of the browser's "Failed to fetch".
 * A stopped request (AbortError) is thrown as it is. In the sample budget it
 * throws without a request (a second lock behind apiUrl's).
 */
export async function fetchOrUnreachable(url, options) {
  if (isSampleBudget) throw sampleRefusal();
  try {
    return await fetch(url, options);
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw unreachableError();
  }
}

const isAuthFormUrl = (url) => /^\/?(login|register)(\/|$)/.test(url);

export const fetchWrapper = async ({
  method = "GET",
  url,
  searchParams = {},
  body,
  additionalOptions,
  useApi = true,
}) => {
  // The sample budget answers every call itself (src/SampleBudget/engine.js);
  // nothing is sent to the server
  if (isSampleBudget) {
    if (!useApi) throw sampleRefusal();
    const { answer } = await import("../SampleBudget/engine");
    const params = Object.fromEntries(
      Object.entries(searchParams).filter(([, value]) => value),
    );
    return answer({ method, url, searchParams: params, body });
  }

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
      // For the errors the server counts (docs/code/usage.md)
      "x-app-version": packageInfo.version,
    },
    body: body && JSON.stringify(body),
    credentials: "include",
    ...additionalOptions,
  };

  const response = await fetchOrUnreachable(_url.toString(), options);

  let json = null;
  try {
    json = await response.json();
  } catch (error) {
    // A request stopped while its answer was arriving (a search the user
    // typed past) stops here: pass it on, as a stop before the answer is
    if (error?.name === "AbortError") throw error;
    // An error's body may be a proxy's HTML page; a success's must be JSON
    if (response.ok) console.error(error);
  }

  if (!response.ok) {
    if (isUnreachableAnswer(response.status, json)) throw unreachableError();
    json ??= { error: "" };
    let message = `${response.status}: `;
    switch (response.status) {
      case 404:
        message += `${_url} - ${json.error}`;
        break;
      case 500:
      case 503: // the backend's own (a restore under way); a proxy's is unreachable
      case 410:
      case 400:
        message += `${json.error}`;
        break;
      case 401:
        // The auth gate sends no message; passkey errors explain themselves
        // and are read on the sign-in form, where a number means nothing
        if (json.error && isAuthFormUrl(url)) message = json.error;
        else message += json.error || "Unauthorized";
        break;
      default:
        break;
    }
    if (response.status === 401 && useApi && !isAuthFormUrl(url)) {
      signedOutHandler?.();
    }
    throw new ApiError(response.status, message, json.errorCode);
  }

  return json ?? { error: "" };
};
