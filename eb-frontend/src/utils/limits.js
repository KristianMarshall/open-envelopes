// The app's limits that are counted when someone runs into one
// (docs/code/usage.md, "Limits"). The server takes only these
// (eb-backend/db/queries/LimitHit.queries.js), so a new one goes in both.
export const LIMITS = {
  tooManyFiles: "Assistant: too many files",
  fileTooBig: "Assistant: a file that's too big",
  pdf: "Assistant: a PDF",
  spreadsheet: "Assistant: a spreadsheet that isn't a CSV file",
  word: "Assistant: a Word document",
  picture: "Assistant: a picture it can't read",
  otherFile: "Assistant: another kind of file",
  noTransactions: "Import: a file without transactions it can read",
  tooManyTransactions: "Import: too many transactions at once",
  formulaRange: "Budget Config: a formula with a range",
  pasteTooLong: "Pasting: more rows than fit on the page",
};

/** An error for the user that is also counted as a limit: `countLimit(error.limit)` */
export const limitError = (message, limit) => Object.assign(new Error(message), { limit });

/** Which kind of file the assistant can't take: only its kind, never its name */
export function refusedKind({ name, type }) {
  if (/\.pdf$/i.test(name)) return LIMITS.pdf;
  if (/\.(xls[xm]?|ods|numbers)$/i.test(name)) return LIMITS.spreadsheet;
  if (/\.(docx?|odt|pages)$/i.test(name)) return LIMITS.word;
  if (type.startsWith("image/") || /\.(heic|heif)$/i.test(name)) return LIMITS.picture;
  return LIMITS.otherFile;
}
