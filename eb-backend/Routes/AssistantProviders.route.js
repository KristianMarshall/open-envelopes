// The assistant's providers and their models, managed in Settings. Keys are
// write-only: no response holds one (only hasKey and providerKeyLast4).
// The model from the server's .env is listed first as a read-only entry
// ("From server settings", providerID "env"). See db/queries/AssistantProvider.queries.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const { parseId } = require("../utils/common");
const { assistantProviderTable } = require("../db/queries");
const { envModel } = require("../Assistant/model");

const providerID = (req) => parseId(req.params.id, "Invalid provider ID");

router.get(
  "/assistant/providers",
  asyncHandler(async (_req, res) => {
    const providers = await assistantProviderTable.getProviders();
    const env = envModel();
    res.send({
      // Whether keys can be saved (ASSISTANT_SECRET_KEY is set)
      canStoreKeys: Boolean(process.env.ASSISTANT_SECRET_KEY),
      providers: [
        ...(env
          ? [
              {
                providerID: env.id,
                providerName: env.provider,
                providerKind: env.kind,
                providerBaseURL: env.baseURL ?? null,
                hasKey: Boolean(env.apiKey),
                providerKeyLast4: null,
                readOnly: true,
                models: [{ modelID: env.id, modelName: env.name, modelLabel: env.label }],
              },
            ]
          : []),
        ...providers,
      ],
    });
  }),
);

router.post(
  "/assistant/providers",
  asyncHandler(async (req, res) => {
    const provider = assistantProviderTable.providerFromBody(req.body, true);
    res.status(201).send(await assistantProviderTable.createProvider(provider));
  }),
);

router.patch(
  "/assistant/providers/:id",
  asyncHandler(async (req, res) => {
    const id = providerID(req);
    const provider = assistantProviderTable.providerFromBody(req.body, false);
    await assistantProviderTable.updateProvider(id, provider);
    res.send({});
  }),
);

router.delete(
  "/assistant/providers/:id",
  asyncHandler(async (req, res) => {
    await assistantProviderTable.deleteProvider(providerID(req));
    res.send({});
  }),
);

module.exports = router;
