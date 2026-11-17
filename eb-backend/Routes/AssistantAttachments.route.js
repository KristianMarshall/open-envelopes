// Images for the assistant's chat: the browser uploads one (already shrunk) as
// the raw request body and gets a URL to put in its message's file part;
// GET sends the image back for the panel to show. Scoped to the signed-in
// user. See Assistant/modelImages.js and db/queries/AssistantAttachment.queries.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
const { assistantAttachmentTable } = require("../db/queries");
const { sniffImageType } = require("../Assistant/modelImages");

const NOT_AN_IMAGE = "Attach a JPEG, PNG, WebP or GIF image.";
const rawImage = express.raw({
  type: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  limit: "2mb",
});

// body-parser's "too large" error answers with its own wording
const parseImage = (req, res, next) =>
  rawImage(req, res, (error) =>
    next(
      error?.type === "entity.too.large"
        ? new ApiError(413, "That image is larger than 2 MB.")
        : error,
    ),
  );

router.post(
  "/assistant/attachments",
  parseImage,
  asyncHandler(async (req, res) => {
    const mediaType = sniffImageType(req.body);
    if (!mediaType) throw new ApiError(400, NOT_AN_IMAGE);
    const name = req.query.name ?? "image";
    if (typeof name !== "string" || name.length > 200)
      throw new ApiError(400, "The file name can be at most 200 characters.");
    const id = await assistantAttachmentTable.createAttachment(req.user.userID, {
      mediaType,
      name: name || "image",
      data: req.body,
    });
    res.send({
      id,
      url: `/api/assistant/attachments/${id}`,
      mediaType,
      filename: name || "image",
    });
  }),
);

router.get(
  "/assistant/attachments/:id",
  asyncHandler(async (req, res) => {
    const image = await assistantAttachmentTable.getAttachment(
      req.user.userID,
      parseId(req.params.id, "That image doesn't exist."),
    );
    res.set("Cache-Control", "private, max-age=31536000, immutable");
    // helmet's default (same-origin) would hide it from a page on another
    // port of the same host: the Vite dev server calling the backend directly
    res.set("Cross-Origin-Resource-Policy", "same-site");
    res.type(image.mediaType).send(image.data);
  }),
);

module.exports = router;
