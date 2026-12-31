// The AI services this browser's user agreed to send questions to (their
// names: a model's `service`), remembered in localStorage. The assistant asks
// once for each, before anything is sent to it (SendNotice.jsx).
const STORAGE_KEY = "assistantAgreedServices";

export const agreedServices = () => {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? [];
  } catch {
    return []; // storage blocked: it asks again on the next visit
  }
};

/** Remembers another service, and answers the list with it */
export const agreeToService = (service) => {
  const services = [...agreedServices(), service];
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(services));
  } catch {
    // the OK then only lasts until the page is closed
  }
  return services;
};
