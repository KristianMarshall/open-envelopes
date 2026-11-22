// What an edit of an activity row sends: the fields that changed. The API
// takes a partial row (`null` clears a field) and checks the whole row after
// laying it over the stored one; it also works out a trade's rate, fee and
// CAD amount (a typed amount wins over the rate or fee), so nothing here
// needs to.
import {
  ACTIVITY_COLUMNS,
  toISODate,
} from "../../Undo/resources/portfolioActivityColumns";
import { signedAmount } from "./activityFields";

// An empty cell is null, and a date is text, for comparing and sending
const normalised = (value) => {
  const text = toISODate(value);
  return text === undefined || text === "" ? null : text;
};

/**
 * The fields of `updated` that differ from `original`, with the row's
 * `activityID`; nothing else when no field changed. A typed amount is given
 * its type's sign first (people type it without one), so typing the amount
 * a row already has changes nothing.
 */
export function activityChanges(updated, original) {
  const amount = normalised(updated.activityAmount);
  const row = {
    ...updated,
    activityAmount:
      amount == null ? null : signedAmount(updated.activityType, amount),
  };
  const changes = { activityID: original.activityID };
  for (const column of ACTIVITY_COLUMNS) {
    const value = normalised(row[column]);
    if (value !== normalised(original[column])) changes[column] = value;
  }
  return changes;
}

/** Whether `activityChanges` found anything to save */
export const hasChanges = (changes) => Object.keys(changes).length > 1;
