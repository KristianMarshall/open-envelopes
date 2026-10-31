import ApiError from "./ApiError";

const baseUrl = import.meta.env.VITE_APP_BACKEND_URL || window.location.origin;

const port = import.meta.env.VITE_APP_BACKEND_PORT;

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
      "x-api-key": import.meta.env.VITE_APP_BACKEND_KEY,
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
    throw new ApiError(response.status, message, json.errorCode);
  }

  return json;
};
