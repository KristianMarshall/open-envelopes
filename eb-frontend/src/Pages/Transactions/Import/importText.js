// The words of the import's screens that more than one of them uses
import { DateTime } from "luxon";

/** "Dec 19", with the year when it isn't this one */
export function dayText(date) {
  const day = DateTime.fromISO(date);
  return day.toLocaleString({
    month: "short",
    day: "numeric",
    year: day.year === DateTime.now().year ? undefined : "numeric",
  });
}

/** The lines that couldn't be read, at most three of them spelled out */
export function errorsText(errors) {
  const some = errors
    .slice(0, 3)
    .map(({ line, text }) => `line ${line}: ${text}`)
    .join("; ");
  const more = errors.length > 3 ? `; and ${errors.length - 3} more` : "";
  return errors.length === 1
    ? `One line couldn't be read, so it isn't included (${some}).`
    : `${errors.length} lines couldn't be read, so they aren't included (${some}${more}).`;
}
