// The images in the assistant's chat, the pure parts. A message holds an
// image as a file part whose URL is an upload (/api/assistant/attachments/<id>,
// see Routes/AssistantAttachments.route.js). The chat route checks the parts
// with `checkImageParts`, loads the bytes of `modelImageIDs(...)` from the
// database and sends the model `withModelImages(...)`: the newest few images
// as data URLs, every other one as a line of text (to the model they would
// cost tokens each turn). The saved conversation keeps the URLs.

const MAX_IMAGES_PER_MESSAGE = 4;
const MAX_IMAGES_FOR_MODEL = 4;
const URL_PATTERN = /^\/api\/assistant\/attachments\/(\d+)$/;

const ApiError = require("../utils/ApiError");

const isFile = (part) => part.type === "file";

/** The media type an image's first bytes say it is, or undefined for anything else */
const sniffImageType = (bytes) => {
  if (!Buffer.isBuffer(bytes)) return undefined;
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)
    return "image/jpeg";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return "image/png";
  if (bytes.subarray(0, 4).toString("latin1") === "GIF8") return "image/gif";
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP"
  )
    return "image/webp";
  return undefined;
};

/** The ID an attachment URL names, or undefined for any other URL */
const attachmentID = (url) => {
  const match = typeof url === "string" ? URL_PATTERN.exec(url) : null;
  return match ? Number(match[1]) : undefined;
};

/**
 * Throws a 400 unless every file part is an upload in a user message, at most
 * 4 to a message.
 */
const checkImageParts = (messages) => {
  for (const message of messages) {
    const files = message.parts.filter(isFile);
    if (message.role !== "user" && files.length > 0)
      throw new ApiError(400, "Images must be uploaded first.");
    if (files.some((part) => attachmentID(part.url) === undefined))
      throw new ApiError(400, "Images must be uploaded first.");
    if (files.length > MAX_IMAGES_PER_MESSAGE)
      throw new ApiError(400, "At most 4 images per message.");
  }
};

/** The IDs of every image in the conversation, in order */
const allImageIDs = (messages) =>
  messages.flatMap((message) =>
    message.parts.filter(isFile).map((part) => attachmentID(part.url)),
  );

/** The IDs of the newest images (the ones the model gets to see), without repeats */
const modelImageIDs = (messages) => [
  ...new Set(allImageIDs(messages).slice(-MAX_IMAGES_FOR_MODEL)),
];

/**
 * The messages as the model gets them.
 * @param {Array} messages - UI messages whose file parts passed `checkImageParts`
 * @param {Map<number, {mediaType: string, base64: string}>} loaded - the
 *   newest images' data, by ID (an ID missing from it is no longer available)
 * @param {boolean} vision - false for a model that can't read images: then
 *   every image is text
 */
const withModelImages = (messages, loaded, vision) => {
  const seeable = new Set(vision ? modelImageIDs(messages) : []);
  const textPart = (text) => ({ type: "text", text });
  return messages.map((message) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (!isFile(part)) return part;
      const id = attachmentID(part.url);
      if (!seeable.has(id))
        return textPart(`[Image attached earlier: ${part.filename ?? "image"}]`);
      const image = loaded.get(id);
      if (!image) return textPart("[An image that is no longer available]");
      return {
        type: "file",
        mediaType: image.mediaType,
        filename: part.filename,
        url: `data:${image.mediaType};base64,${image.base64}`,
      };
    }),
  }));
};

module.exports = {
  sniffImageType,
  attachmentID,
  checkImageParts,
  allImageIDs,
  modelImageIDs,
  withModelImages,
};
