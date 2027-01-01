// What the loan dialog's fields hold, checked: used by LoanDialog.jsx.
import { DateTime } from "luxon";
import { parseAmount } from "../../utils/amount";
import { shortDate } from "../../utils/common";

export const LOAN_KINDS = [
  { value: "fixedMortgage", label: "Fixed rate mortgage" },
  { value: "variableMortgage", label: "Variable rate mortgage" },
  { value: "other", label: "Car, student, line of credit or other loan" },
];

export const FREQUENCIES = [
  { value: 12, label: "Monthly" },
  { value: 24, label: "Twice a month" },
  { value: 26, label: "Every 2 weeks" },
  { value: 52, label: "Weekly" },
];

/** The percent typed ("4.79", "4.79%"); NaN when it isn't one from 0 to 100 */
export function parseRate(text) {
  const trimmed = text.trim().replace(/\s*%$/, "");
  const rate = trimmed === "" ? NaN : Number(trimmed);
  return rate >= 0 && rate <= 100 ? Math.round(rate * 1000) / 1000 : NaN;
}

/**
 * @param {{ kind: string, rate: string, payment: string, frequency: number,
 *   payday: DateTime|null }} fields - As typed
 * @returns {{ terms: object, errors: object }} The loan's columns, and a
 *   message for each field that isn't right yet
 */
export function readTerms({ kind, rate, payment, frequency, payday }) {
  const terms = {
    loanKind: kind,
    loanRate: parseRate(rate),
    loanPayment: parseAmount(payment),
    loanFrequency: frequency,
    // A date still being typed can have a year like 0002
    loanPayday:
      payday?.isValid && payday.year >= 1900 ? payday.toISODate() : null,
  };
  const errors = {
    kind: kind ? undefined : "Pick one",
    rate: Number.isNaN(terms.loanRate) ? "Enter a percent" : undefined,
    payment: terms.loanPayment > 0 ? undefined : "Enter the payment",
    payday: terms.loanPayday ? undefined : "Pick a date",
  };
  return { terms, errors };
}

/**
 * The day a balance is from: not after today, nor before `earliest`.
 *
 * @param {DateTime|null} day - As picked
 * @param {string} [earliest] - yyyy-MM-dd
 * @returns {{ date: string|null, error: string|undefined }}
 */
export function readStatementDate(day, earliest) {
  // A date still being typed can have a year like 0002
  if (!day?.isValid || day.year < 1900)
    return { date: null, error: "Pick a date" };
  const date = day.toISODate();
  if (date > DateTime.now().toISODate())
    return { date: null, error: "Pick today or earlier" };
  if (earliest && date < earliest)
    return { date: null, error: `Pick ${shortDate(earliest)} or later` };
  return { date, error: undefined };
}

export const hasErrors = (errors) => Object.values(errors).some(Boolean);
