// Assistant tools for the memory notes (see docs/features/assistant/plan.md, "Phase 5b").
// Notes change no budget data, so the writes have `approval: false` (no
// Approve card, see approval.js), but they are not readOnly: over MCP they need
// the budget:write scope. They aren't recorded for undo; the user edits or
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

const whenOn = (run) => async (args, ctx) => {
  if (!(await assistantMemoryTable.getMemoryEnabled(ctx.userID)))
    throw new ApiError(400, "Memory is switched off in Settings.");
  return run(args, ctx);
};

module.exports = [
  {
    name: "search_memory",
    description:
      "Searches the notes you kept about this user, and the titles and summaries " +
      "of their saved chats, for any of the words in `query` (leave it empty for " +
      "the newest). Use it for notes that aren't in your prompt and for " +
      '"what did we talk about last month?".',
    input: z.object({ query: z.string().max(100).optional() }),
    readOnly: true,
    run: whenOn(({ query }, ctx) => assistantMemoryTable.searchMemory(ctx.userID, query)),
  },
  {
    name: "remember",
    description:
      "Keeps a short note about how this user budgets, so you know it in later " +
      "chats. It runs at once, without the user's approval. Returns the memoryID.",
    input: z.object({ kind, text: noteText }),
    readOnly: false,
    approval: false,
    run: whenOn(({ kind, text }, ctx) =>
      assistantMemoryTable.createMemory(
        ctx.userID,
        assistantMemoryTable.memoryFromBody({ memoryKind: kind, memoryText: text }, true),
        ctx.conversationID,
      ),
    ),
  },
  {
    name: "update_memory",
    description:
      "Rewrites a note (its kind, its text or both) instead of adding a " +
      "duplicate. memoryID is the number shown with the note.",
    input: z.object({ memoryID: rowID("memoryID"), kind: kind.optional(), text: noteText.optional() }),
    readOnly: false,
    approval: false,
    run: whenOn(({ memoryID, kind, text }, ctx) =>
      assistantMemoryTable.updateMemory(
        ctx.userID,
        memoryID,
        assistantMemoryTable.memoryFromBody({ memoryKind: kind, memoryText: text }, false),
      ),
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
