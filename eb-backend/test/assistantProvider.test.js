const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const { providerFromBody } = require("../db/queries/AssistantProvider.queries");

const providerBody = (modelReasoningEffort) => ({
  providerName: "Azure",
  providerKind: "openai-compatible",
  providerBaseURL: "https://resource.services.ai.azure.com/openai/v1",
  models: [
    {
      modelName: "gpt-6-luna",
      modelLabel: "GPT-6 Luna",
      modelReasoningEffort,
    },
  ],
});

test("provider models accept supported reasoning efforts or the provider default", () => {
  assert.equal(providerFromBody(providerBody("low"), true).models[0].modelReasoningEffort, "low");
  assert.equal(providerFromBody(providerBody(null), true).models[0].modelReasoningEffort, null);
  assert.throws(
    () => providerFromBody(providerBody("invalid"), true),
    (error) => error instanceof ApiError && error.status === 400 && /modelReasoningEffort/.test(error.message),
  );
});

test("provider models accept the vision flag", () => {
  const body = providerBody(null);
  body.models[0].modelVision = false;
  assert.equal(providerFromBody(body, true).models[0].modelVision, false);
  body.models[0].modelVision = "maybe";
  assert.throws(
    () => providerFromBody(body, true),
    (error) => error instanceof ApiError && error.status === 400 && /modelVision/.test(error.message),
  );
});
