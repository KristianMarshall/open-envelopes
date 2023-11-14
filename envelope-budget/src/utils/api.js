const baseUrl = process.env.REACT_APP_BACKEND_URL + "api/"; //TODO change back to env var

export const fetchWrapper = async (arg1, url, body, additionalOptions) => {
  // if called with one argument, default to 'GET' method
  const _method = url ? arg1.toUpperCase() : "GET";
  // if called without method arg, the first
  const _url = url || arg1;

  const options = {
    method: _method,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-api-key": process.env.REACT_APP_BACKEND_KEY,
    },
    body: body && JSON.stringify(body), // body can be undefined, that's ok
    ...additionalOptions,
  };

  const response = await fetch(`${baseUrl}${_url}`, options);

  let json = { error: "" };
  try {
    json = await response.json();
  } catch (error) {}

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
      default:
        break;
    }
    throw new Error(message);
  }

  return json;
};
