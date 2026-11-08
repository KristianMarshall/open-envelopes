// One random ID per page load. The API calls send it as `x-tab-id` and the
// event stream as `?tabId=`, so the server doesn't echo a change back to the
// tab that made it while still telling the other tabs of the same browser
// (which share the session cookie).
export const tabId = crypto.randomUUID();
