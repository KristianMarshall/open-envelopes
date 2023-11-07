const baseUrl = process.env.REACT_APP_BACKEND_URL + "api/";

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

  return fetch(`${baseUrl}${_url}`, options)
    .then(async (response) => {
      return await response?.json();
    })
    .catch((e) => {
      console.error(e.message);
    });
};
