// What the portfolio activity API and the Portfolio page share: the columns
// a client may set, and dates as text. Pure, so it is easy to unit test.
import { DateTime } from "luxon";

/** The columns a client may set (the API's `activityColumns`) */
export const ACTIVITY_COLUMNS = [
  "portfolioAccountID",
  "activityDate",
  "activityType",
  "securityID",
  "activityQuantity",
  "activityPrice",
  "activitySplitNew",
  "activitySplitOld",
  "activityFee",
  "activityNativeAmount",
  "activityFillTime",
  "activityAmount",
  "activityBookingDate",
  "activityConversionRate",
  "activityConversionMemo",
  "activityMemo",
];

/** A date as yyyy-MM-dd text (a grid row holds either text or a Luxon date) */
export const toISODate = (date) =>
  DateTime.isDateTime(date) ? date.toISODate() : date;
