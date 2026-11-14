// The assistant's tool registry: every tool, in one array. A tool is plain
// data, { name, description, input (zod), readOnly, run(args, ctx) }, where
// ctx is { sourceID, today } (the tab's ID for SSE echo-skipping, and the
// user's local date as yyyy-MM-dd). See docs/ai-assistant.md.
module.exports = [
  ...require("./accounts"),
  ...require("./envelopes"),
  ...require("./vendors"),
  ...require("./transactions"),
  ...require("./envelopeTransfers"),
  ...require("./reports"),
];
