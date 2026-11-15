// The assistant's tool registry: every tool, in one array. A tool is plain
// data, { name, description, input (zod), readOnly, run(args, ctx) }, where
// ctx is { sourceID, today } (the SSE source ID of the change, see
// Routes/Assistant.route.js, and the user's local date as yyyy-MM-dd). A tool
// that isn't readOnly asks for approval, and has a `summary` argument the
// caller strips before run(); `destructive: true` marks deletes. A tool with
// `browser: true` has no run(): the chat panel does it on the open page.
// See docs/ai-assistant.md.
module.exports = [
  ...require("./accounts"),
  ...require("./envelopes"),
  ...require("./vendors"),
  ...require("./transactions"),
  ...require("./envelopeTransfers"),
  ...require("./netWorth"),
  ...require("./reports"),
  ...require("./browser"),
];
