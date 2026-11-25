// Assistant tools for the memory notes (see docs/features/assistant/plan.md,
// "Phase 5b", and docs/features/assistant/household-memory.md). A note is the household's
// (`shared`: every member's assistant gets it) or this user's own. Notes
// change no budget data, so the writes have `approval: false` (no Approve
// card, see approval.js), but they are not readOnly: over MCP they need the
// budget:write scope. They aren't recorded for undo; the user edits or
// deletes notes in Settings. ctx.userID is the signed-in user (the chat route
// and MCP both set it); with the user's memory switch off every tool refuses.
const { assistantMemoryTable } = require("../../db/queries");
const ApiError = require("../../utils/ApiError");
const { z, rowID } = require("./schemas");

const kind = z
  .enum(assistantMemoryTable.KINDS)
  .describe(
    "preference: how the user budgets or wants help. decision: a change and why. goal: a target with a date. fact: a lasting fact (pay schedule, yearly bills, vendor to envelope).",
  );
const noteText = z.string().max(500).describe("One short sentence, at most 500 characters.");
const shared = z
  .boolean()
  .describe(
    "true for anything about the budget itself (how an envelope is used, pay, bills, vendors, the household's goals): every member's assistant sees it. false for how this person wants help, or when they say it's just for them.",
  );

const whenOn = (run) => async (args, ctx) => {
  if (!(await assistantMemoryTable.getMemoryEnabled(ctx.userID)))
    throw new ApiError(400, "Memory is switched off in Settings.");
  return run(args, ctx);
};

const noteBody = ({ kind, text, shared }, isNew) =>
  assistantMemoryTable.memoryFromBody(
    { memoryKind: kind, memoryText: text, memoryShared: shared },
    isNew,
  );

module.exports = [
  {
    name: "search_memory",
    description:
      "Searches the household's notes, your notes about this user, and the titles " +
      "and summaries of this user's saved chats, for any of the words in `query` " +
      "(leave it empty for the newest). Use it for notes that aren't in your " +
      'prompt and for "what did we talk about last month?".',
    input: z.object({ query: z.string().max(100).optional() }),
    readOnly: true,
    run: whenOn(({ query }, ctx) => assistantMemoryTable.searchMemory(ctx.userID, query)),
  },
  {
    name: "remember",
    description:
      "Keeps a short note so you know it in later chats: the household's " +
      "(shared) or this user's own. It runs at once, without the user's " +
      "approval. Returns the memoryID.",
    input: z.object({ kind, text: noteText, shared }),
    readOnly: false,
    approval: false,
    run: whenOn((args, ctx) =>
      assistantMemoryTable.createMemory(ctx.userID, noteBody(args, true), ctx.conversationID),
    ),
  },
  {
    name: "update_memory",
    description:
      "Rewrites a note (its kind, its text, whether it is the household's, or " +
      "all of them) instead of adding a duplicate, e.g. shared false when the " +
      'user says "make that just for me". memoryID is the number shown with the note.',
    input: z.object({
      memoryID: rowID("memoryID"),
      kind: kind.optional(),
      text: noteText.optional(),
      shared: shared.optional(),
    }),
    readOnly: false,
    approval: false,
    run: whenOn(({ memoryID, ...args }, ctx) =>
      assistantMemoryTable.updateMemory(ctx.userID, memoryID, noteBody(args, false)),
    ),
  },
  {
    name: "forget",
    description:
      "Deletes a note, e.g. when the user asks you to forget something. " +
      "memoryID is the number shown with the note.",
    input: z.object({ memoryID: rowID("memoryID") }),
    readOnly: false,
    destructive: true,
    approval: false,
    run: whenOn(({ memoryID }, ctx) => assistantMemoryTable.deleteMemory(ctx.userID, memoryID)),
  },
];
