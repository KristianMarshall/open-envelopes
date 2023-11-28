const baseUrl = import.meta.env.VITE_APP_BACKEND_URL + "api/";
// const baseUrl = "http://localhost:3001/" + "api/";

export const fetchWrapper = async ({
  method = "GET",
  url,
  searchParams = {},
  body,
  additionalOptions,
}) => {
  const _url = new URL(url, baseUrl);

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
    ...additionalOptions,
  };

  const response = await fetch(_url.toString(), options);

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
