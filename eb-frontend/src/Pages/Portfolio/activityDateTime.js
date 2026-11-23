// An activity's date and optional fill time as the one value that the Date
// column and the phone dialog show and edit. The API stores them as two
// fields. 12:00 AM means no time, since a date and time picker can't hold a
// date with an empty time. Pure, so it is easy to unit test.
import { DateTime } from "luxon";
import { toISODate } from "../../Undo/resources/portfolioActivityColumns";

const hasTime = (value) => value.hour !== 0 || value.minute !== 0;

/** The row's date and time, a fill time in the zone it was saved with */
export function activityDateTime(row) {
  if (row.activityFillTime)
    return DateTime.fromISO(row.activityFillTime, { setZone: true });
  if (!row.activityDate || DateTime.isDateTime(row.activityDate))
    return row.activityDate;
  return DateTime.fromISO(row.activityDate);
}

/**
 * The fields to save for an edited value. `stored` is the row before the
 * edit (nothing for a new one): an unchanged value keeps its fields, so a
 * saved time keeps its zone and seconds. A changed time is saved in the
 * device's zone, whose offset is the right one for the new date.
 */
export function dateFieldsFrom(value, stored) {
  if (!value?.isValid) return { activityDate: value };
  if (stored && +value === +activityDateTime(stored))
    return {
      activityDate: toISODate(stored.activityDate),
      activityFillTime: stored.activityFillTime ?? null,
    };
  const local = value.setZone("local", { keepLocalTime: true });
  return {
    activityDate: local.toISODate(),
    activityFillTime: hasTime(value)
      ? local.toFormat("yyyy-MM-dd'T'HH:mmZZ")
      : null,
  };
}

/** The time the Date column adds after the date, or nothing */
export const timeText = (value) =>
  value?.isValid && hasTime(value)
    ? value.setLocale("en-US").toFormat("h:mm a")
    : "";
