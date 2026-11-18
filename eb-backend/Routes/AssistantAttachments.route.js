// Images and CSV files for the assistant's chat: the browser uploads one (an image already shrunk) as
// the raw request body and gets a URL to put in its message's file part;
// GET sends it back for the panel to show. Scoped to the signed-in
// user. See Assistant/modelImages.js and db/queries/AssistantAttachment.queries.js.
const express = require("express");
const router = express.Router();
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { parseId } = require("../utils/common");
const { assistantAttachmentTable } = require("../db/queries");
const {
  MAX_CSV_BYTES,
  CSV_MEDIA_TYPE,
  CSV_UPLOAD_TYPES,
  sniffImageType,
  isCsvText,
} = require("../Assistant/modelImages");

const NOT_AN_IMAGE = "Attach a JPEG, PNG, WebP or GIF image, or a CSV file.";
const rawImage = express.raw({
  type: ["image/jpeg", "image/png", "image/webp", "image/gif"],
  limit: "2mb",
});

const rawCsv = express.raw({ type: CSV_UPLOAD_TYPES, limit: MAX_CSV_BYTES });

// body-parser's "too large" error answers with its own wording; each parser
// skips a request of the other's type
const tooLarge = (error, message) =>
  error?.type === "entity.too.large" ? new ApiError(413, message) : error;
const parseUpload = (req, res, next) =>
  rawImage(req, res, (imageError) =>
    imageError
      ? next(tooLarge(imageError, "That image is larger than 2 MB."))
      : rawCsv(req, res, (csvError) =>
          next(tooLarge(csvError, "That file is larger than 200 KB.")),
        ),
  );

router.post(
  "/assistant/attachments",
  parseUpload,
  asyncHandler(async (req, res) => {
    // The type the client sent decides which check the bytes must pass
    const isText = Boolean(req.is(CSV_UPLOAD_TYPES));
    const mediaType = isText
      ? isCsvText(req.body) && CSV_MEDIA_TYPE
      : sniffImageType(req.body);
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
