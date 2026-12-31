// The budget assistant: GET /api/assistant says whether it is switched on,
// POST /api/assistant/chat runs one turn of the conversation. The browser
// sends the whole conversation each time (the AI SDK's UI messages); the reply
// streams back in the AI SDK's UI message stream, and the finished
// conversation is saved (AssistantConversations.route.js lists it). See
// docs/features/assistant/plan.md. A user message may hold images or CSV files (file parts that name an
// upload, see AssistantAttachments.route.js and Assistant/modelImages.js).
// The request also says which page the user is on and where the chat sits
// (`page`, Assistant/pageContext.js). While the household's switch is on, a
// model whose provider has a web search gets it (Assistant/webSearch.js).
const express = require("express");
const { rateLimit } = require("express-rate-limit");
const {
  streamText,
  convertToModelMessages,
  toUIMessageStream,
  pipeUIMessageStreamToResponse,
  safeValidateUIMessages,
  isStepCount,
  generateId,
} = require("ai");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseISODate } = require("../utils/common");
const { validTabId } = require("../Middleware/eventSource");
const allTools = require("../Assistant/tools");
const memoryToolNames = require("../Assistant/tools/memory").map((tool) => tool.name);
const { toAiSdkTools } = require("../Assistant/aiSdkTools");
const {
  loadModels,
  publicModel,
  chooseModel,
  modelSettings,
} = require("../Assistant/model");
const { systemPrompt } = require("../Assistant/systemPrompt");
const { approvalSecret, toolApprovalFor } = require("../Assistant/approval");
const {
  userTable,
  categoryTable,
  assistantConversationTable,
  assistantMemoryTable,
  assistantAttachmentTable,
  settings,
} = require("../db/queries");
const { reportError } = require("../Services/errorReports.service");
const { summarizeConversation } = require("../Assistant/summary");
const { historyForModel, newestMessages } = require("../Assistant/modelHistory");
const { checkPage, withPageLine } = require("../Assistant/pageContext");
const {
  checkImageParts,
  allImageIDs,
  modelImageIDs,
  withModelImages,
} = require("../Assistant/modelImages");
const { mcpEnabled } = require("../Assistant/mount");
const { WEB_SEARCH, webSearchTool, slimSearchResults } = require("../Assistant/webSearch");

// The whole chat comes in each request; the model gets its newest messages
// (newestMessages), so this only bounds the request
const MAX_MESSAGES = 1000;
const MAX_STEPS = 8;
// Thinking counts towards it, so leave room for both
const MAX_OUTPUT_TOKENS = 32000;

// Each chat request costs money, so it has its own, lower limit per IP
// (ASSISTANT_RATE_LIMIT per 15 minutes; the e2e backend raises it)
const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.ASSISTANT_RATE_LIMIT) || 100,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

// The assistant's writes are announced to every tab, the one that asked
// included (a tab's own ID would be skipped), so its open page updates. The
// source is "assistant:<tab ID>" (the asking tab's, from x-tab-id): events
// carry it, so that tab can tell they are its own assistant's (see MainLayout)
const sseSourceID = (req) => {
  const tab = validTabId(req.get("x-tab-id"));
  return tab ? `assistant:${tab}` : "assistant";
};

router.get(
  "/assistant",
  asyncHandler(async (req, res) => {
    const models = await loadModels();
    res.send({
      enabled: models.length > 0,
      models: models.map(publicModel),
      approval: await userTable.getAssistantApproval(req.user.userID),
      mcp: mcpEnabled(),
      // The panel offers "Set up my budget" only while there is nothing to set up
      budgetEmpty: !(await categoryTable.hasOwnEnvelopes()),
      // The household's "Search the web" switch (Settings > Assistant)
      webSearch: (await settings.getAppSettings()).assistantWebSearch,
    });
  }),
);

// { enabled }: whether the assistant may search the web, for the whole household
router.patch(
  "/assistant/web-search",
  asyncHandler(async (req, res) => {
    const enabled = req.body?.enabled;
    if (typeof enabled !== "boolean")
      throw new ApiError(400, "enabled must be true or false.");
    await settings.updateAppSettings({ assistantWebSearch: enabled });
    res.send({ enabled });
  }),
);

// { approval: "ask" | "allow" }: whether changes wait for the user's Approve
router.patch(
  "/assistant/settings",
  asyncHandler(async (req, res) => {
    res.send(
      await userTable.setAssistantApproval(req.user.userID, req.body?.approval),
    );
  }),
);

// What a reply's metadata says about the model and its tokens (shown in the
// panel). A reply that continues the last assistant message (after an
// approval) adds to the tokens that message already had.
const usageMetadata = (modelID, usage, lastMessage) => {
  const before =
    lastMessage?.role === "assistant" ? lastMessage.metadata?.usage : undefined;
  const sum = (key, tokens) => (before?.[key] ?? 0) + (tokens ?? 0);
  return {
    modelID,
    usage: {
      input: sum("input", usage.inputTokens),
      output: sum("output", usage.outputTokens),
      cachedInput: sum("cachedInput", usage.inputTokenDetails?.cacheReadTokens),
    },
  };
};

// A model refusal is an error in the chat, like a failed request
// A failed model call (the provider refused the request, the network
// dropped, ...) shows its own message in the panel instead of the AI SDK's
// default "An error occurred.", and is logged here
const CHAT_ERROR_PREFIX = "The assistant failed: ";
const chatErrorText = (req) => (error) => {
  const message = error instanceof Error ? error.message : String(error);
  // The AI SDK hands this text back once more when the reply ends
  if (message.startsWith(CHAT_ERROR_PREFIX)) return message;
  console.error("Assistant chat failed:", error);
  reportError("assistant", "Assistant", error, req);
  return `${CHAT_ERROR_PREFIX}${message}`.slice(0, 500);
};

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
    const { id, messages, today, modelID, page } = req.body ?? {};
    const conversationID = assistantConversationTable.conversationID(id);
    // An unknown or missing modelID means the default model
    const model = chooseModel(await loadModels(), modelID);
    if (!model) throw new ApiError(404, "The assistant is not switched on.");
    const date = parseISODate(today);
    // Where the user is; it goes with their newest message (Assistant/pageContext.js)
    const userPage = checkPage(page);
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > MAX_MESSAGES)
      throw new ApiError(400, "Invalid messages.");
    if (messages.some((message) => message?.role !== "user" && message?.role !== "assistant"))
      throw new ApiError(400, "Invalid messages.");
    const validated = await safeValidateUIMessages({ messages });
    if (!validated.success) throw new ApiError(400, "Invalid messages.");
    checkImageParts(validated.data);

    // With the user's memory off there are no memory tools and no notes
    const userID = req.user.userID;
    const memoryOn = await assistantMemoryTable.getMemoryEnabled(userID);
    const tools = memoryOn
      ? allTools
      : allTools.filter((tool) => !memoryToolNames.includes(tool.name));
    const notes = memoryOn ? await assistantMemoryTable.listMemory(userID) : undefined;
    const search = (await settings.getAppSettings()).assistantWebSearch
      ? webSearchTool(model)
      : undefined;
    const aiTools = {
      ...toAiSdkTools(
        tools,
        { sourceID: sseSourceID(req), today: date, userID, conversationID },
        (error, name) => reportError("server", `Assistant: ${name}`, error, req),
      ),
      ...(search ? { [WEB_SEARCH]: search } : {}),
    };
    // Stop the model call when the browser goes away (stop button, closed tab)
    const abort = new AbortController();
    res.on("close", () => abort.abort());

    // The newest attachments go to the model; the conversation takes over the uploads
    const loadedImages = new Map(
      (
        await assistantAttachmentTable.getAttachments(
          userID,
          modelImageIDs(validated.data),
        )
      ).map((row) => [row.id, { mediaType: row.mediaType, data: row.data }]),
    );
    await assistantAttachmentTable.claimAttachments(
      userID,
      conversationID,
      allImageIDs(validated.data),
    );

    const approval = await userTable.getAssistantApproval(req.user.userID);
    // Who is talking, and everyone who shares the budget
    const users = await userTable.listUsers(userID);
    const household = {
      speaker: users.find((user) => user.you)?.userEmail,
      members: users.map((user) => user.userEmail),
    };
    // A long chat: the newest messages, and the saved summary of the rest
    const history = newestMessages(validated.data);
    const earlier = history.leftOut
      ? { summary: (await assistantConversationTable.getSummaryState(userID, conversationID)).summary }
      : undefined;
    const result = streamText({
      ...modelSettings(model),
      system: systemPrompt({ today: date, approval, household, notes, earlier }),
      // Without a failed reply's unanswered reasoning (Assistant/modelHistory.js),
      // with the page line on the newest question
      messages: await convertToModelMessages(
        withModelImages(
          withPageLine(historyForModel(history.messages), userPage),
          loadedImages,
          model.vision,
        ),
        { tools: aiTools },
      ),
      tools: aiTools,
      toolApproval: toolApprovalFor(tools, approval),
      experimental_toolApprovalSecret: approvalSecret(),
      stopWhen: isStepCount(MAX_STEPS),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      abortSignal: abort.signal,
    });
    await pipeUIMessageStreamToResponse({
      response: res,
      stream: toUIMessageStream({
        stream: result.stream.pipeThrough(slimSearchResults()),
        tools: aiTools,
        // The pages a web search's answer cites, shown as links under it
        sendSources: true,
        originalMessages: validated.data,
        // Without it a new reply has the ID "" in the saved conversation,
        // and the panel drops a message with no ID when it is reopened
        generateMessageId: generateId,
        onError: chatErrorText(req),
        // Tool errors keep their own text: the model reads it again next time
        redactToolErrors: false,
        // The finished reply saves the conversation (a stopped one too); a
        // summary of it follows in the background (see Assistant/summary.js)
        onEnd: ({ messages: all }) =>
          assistantConversationTable
            .saveConversation(userID, conversationID, all)
            .then(() =>
              memoryOn
                ? summarizeConversation({
                    userID,
                    conversationID,
                    messages: all,
                    settings: modelSettings(model),
                  })
                : undefined,
            )
            .catch((error) => console.error("Saving the conversation failed:", error)),
        messageMetadata: ({ part }) =>
          part.type === "finish"
            ? usageMetadata(model.id, part.totalUsage, validated.data.at(-1))
            : undefined,
      }).pipeThrough(refusalAsError()),
    });
  }),
);

module.exports = router;
