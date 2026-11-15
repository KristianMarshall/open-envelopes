// The budget assistant: GET /api/assistant says whether it is switched on,
// POST /api/assistant/chat runs one turn of the conversation. The browser
// sends the whole conversation each time (the AI SDK's UI messages); the reply
// streams back in the AI SDK's UI message stream. See docs/ai-assistant.md.
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  streamText,
  convertToModelMessages,
  toUIMessageStream,
  pipeUIMessageStreamToResponse,
  safeValidateUIMessages,
  isStepCount,
} = require("ai");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseISODate } = require("../utils/common");
const tools = require("../Assistant/tools");
const { toAiSdkTools } = require("../Assistant/aiSdkTools");
const { isEnabled, getModelSettings, modelName } = require("../Assistant/model");
const { systemPrompt } = require("../Assistant/systemPrompt");
const { mcpEnabled } = require("../Assistant/mount");

const MAX_MESSAGES = 60;
const MAX_STEPS = 8;
// Thinking counts towards it, so leave room for both
const MAX_OUTPUT_TOKENS = 16000;

// Each chat request costs money, so it has its own, lower limit per IP
// (ASSISTANT_RATE_LIMIT per 15 minutes; the e2e backend raises it)
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.ASSISTANT_RATE_LIMIT) || 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

router.get("/assistant", (_req, res) => {
  const enabled = isEnabled();
  res.send({ enabled, model: enabled ? modelName() : null, mcp: mcpEnabled() });
});

// A model refusal is an error in the chat, like a failed request
const refusalAsError = () =>
  new TransformStream({
    transform(chunk, controller) {
      if (chunk.type === "finish" && chunk.finishReason === "content-filter") {
        controller.enqueue({
          type: "error",
          errorText: "The assistant declined to answer that.",
        });
      }
      controller.enqueue(chunk);
    },
  });

router.post(
  "/assistant/chat",
  chatLimiter,
  asyncHandler(async (req, res) => {
    if (!isEnabled()) throw new ApiError(404, "The assistant is not switched on.");
    const { messages, today } = req.body ?? {};
    const date = parseISODate(today);
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES)
      throw new ApiError(400, "Invalid messages.");
    if (messages.some((message) => message?.role !== "user" && message?.role !== "assistant"))
      throw new ApiError(400, "Invalid messages.");
    const validated = await safeValidateUIMessages({ messages });
    if (!validated.success) throw new ApiError(400, "Invalid messages.");

    const aiTools = toAiSdkTools(tools, { sourceID: req.eventSourceID, today: date });
    // Stop the model call when the browser goes away (stop button, closed tab)
    const abort = new AbortController();
    res.on("close", () => abort.abort());

    const result = streamText({
      ...getModelSettings(),
      system: systemPrompt(date),
      messages: await convertToModelMessages(validated.data, { tools: aiTools }),
      tools: aiTools,
      stopWhen: isStepCount(MAX_STEPS),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: abort.signal,
    });
    await pipeUIMessageStreamToResponse({
      response: res,
      stream: toUIMessageStream({
        stream: result.stream,
        tools: aiTools,
        originalMessages: validated.data,
      }).pipeThrough(refusalAsError()),
    });
  }),
);

module.exports = router;
