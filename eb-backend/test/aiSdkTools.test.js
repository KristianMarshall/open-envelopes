const test = require("node:test");
const assert = require("node:assert/strict");
const { z } = require("zod");
const { toAiSdkTools } = require("../Assistant/aiSdkTools");
const ApiError = require("../utils/ApiError");

// A write tool whose run() throws `error`, turned into an AI SDK tool
const failingTool = (error) =>
  toAiSdkTools(
    [
      {
        name: "rename",
        description: "Renames",
        input: z.object({ summary: z.string() }),
        readOnly: false,
        run: async () => {
          throw error;
        },
      },
    ],
    {},
  ).rename;

const quietly = async (fn) => {
  const original = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = original;
  }
};

test("a duplicate name reaches the model with the API's plain message", async () => {
  const duplicate = Object.assign(new Error("Duplicate entry 'TFSA' for key"), {
    code: "ER_DUP_ENTRY",
  });
  await assert.rejects(failingTool(duplicate).execute({ summary: "x" }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.message, "That name or ID is already in use.");
    return true;
  });
});

test("an ApiError passes through as it is", async () => {
  await assert.rejects(
    failingTool(new ApiError(400, "Too long.")).execute({ summary: "x" }),
    { message: "Too long." },
  );
});

test("any other error is reported without its details", async () => {
  await quietly(() =>
    assert.rejects(
      failingTool(new Error("SELECT * FROM secrets")).execute({ summary: "x" }),
      { message: "The change failed." },
    ),
  );
});
