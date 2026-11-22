// What an edit of an activity row sends: the fields that changed. The API
// takes a partial row (`null` clears a field) and checks the whole row after
// laying it over the stored one.
import {
  ACTIVITY_COLUMNS,
  toISODate,
} from "../../Undo/resources/portfolioActivityColumns";

// What a CAD security's CAD amount is worked out from
const AMOUNT_INPUTS = [
  "activityType",
  "securityID",
  "activityQuantity",
  "activityPrice",
  "activityFee",
  "activityNativeAmount",
];

// An empty cell is null, and a date is text, for comparing and sending
const normalised = (value) => {
  const text = toISODate(value);
  return text === undefined || text === "" ? null : text;
};

/**
 * The fields of `updated` that differ from `original`, with the row's
 * `activityID`; nothing else when no field changed.
 *
 * A CAD security's CAD amount is worked out by the server from the fill when
 * it is empty, so when one of its inputs changed but the amount didn't, the
 * amount is sent as `null` to be worked out again (a USD security's amount is
 * the broker's own and stays).
 *
 * @param {string|undefined} currency - The security's currency, if any
 */
export function activityChanges(updated, original, currency) {
  const changes = { activityID: original.activityID };
  for (const column of ACTIVITY_COLUMNS) {
    const value = normalised(updated[column]);
    if (value !== normalised(original[column])) changes[column] = value;
  }
  const inputChanged = AMOUNT_INPUTS.some((column) => column in changes);
  if (currency === "CAD" && inputChanged && !("activityAmount" in changes))
    changes.activityAmount = null;
  return changes;
}

/** Whether `activityChanges` found anything to save */
export const hasChanges = (changes) => Object.keys(changes).length > 1;
