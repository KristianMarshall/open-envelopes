// The API behind "Got Paid": it moves this month's budget from Available to
// Budget into the envelopes (docs/code/got-paid.md).
import { DateTime } from "luxon";
import { fetchWrapper } from "../../utils/api";

// The date on the user's own clock: the server runs in UTC, so its "today"
// can be a day ahead of the user's in the evening
const localDate = () => DateTime.now().toISODate();

/** The transfers Got Paid would make now */
export function previewAutoCatTrans() {
  return fetchWrapper({
    url: "envelope-transfer/autoTransfer",
    searchParams: { date: localDate() },
  });
}

/** Makes this month's transfers; returns the created rows with their IDs */
export function autoCatTrans() {
  return fetchWrapper({
    method: "POST",
    url: "envelope-transfer/autoTransfer",
    body: { date: localDate() },
  });
}
