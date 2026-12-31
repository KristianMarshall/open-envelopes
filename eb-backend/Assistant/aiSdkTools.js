// Turns the tool registry (Assistant/tools) into the AI SDK's tool set for
// streamText. `ctx` is { sourceID, today }, handed to every tool's run().
// A tool that changes data has a `summary` argument for the approval card;
// it is removed before run().
// A thrown ApiError reaches the model as the tool's error, so it can correct
// its arguments, and so does a duplicate name or a missing reference, with the
// API's plain message (databaseErrorMessage); any other error is logged and
// reported without details (a database message could hold SQL); the original
// is the error's cause, and `onError(error, name)` counts it.
const { tool } = require("ai");
const ApiError = require("../utils/ApiError");
const { databaseErrorMessage } = require("../Middleware/errorHandler");

const toAiSdkTools = (tools, ctx, onError) =>
  Object.fromEntries(
    tools.map(({ name, description, input, readOnly, browser, run }) => [
      name,
      // A browser tool has no execute: the stream ends at its call and the
      // chat panel answers it
      browser
        ? tool({ description, inputSchema: input })
        : tool({
            description,
            inputSchema: input,
            execute: async ({ summary: _summary, ...args }) => {
              try {
                return await run(args, ctx);
              } catch (error) {
                if (error instanceof ApiError) throw error;
                if (databaseErrorMessage(error))
                  throw new ApiError(400, databaseErrorMessage(error));
                console.error(error);
                onError?.(error, name);
                throw new Error(readOnly ? "The lookup failed." : "The change failed.", {
                  cause: error,
                });
              }
            },
          }),
    ]),
  );

module.exports = { toAiSdkTools };
