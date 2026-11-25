// The attachments in the assistant's chat, the pure parts: images and CSV
// files. A message holds one as a file part whose URL is an upload
// (/api/assistant/attachments/<id>, see Routes/AssistantAttachments.route.js).
// The chat route checks the parts with `checkImageParts`, loads the bytes of
// `modelImageIDs(...)` from the database and sends the model
// `withModelImages(...)`: the newest few attachments in full (an image as a
// data URL, a CSV as text; to a model without vision an image is a line of
// text), every other one as a line of text (they would cost tokens each turn).
// The saved conversation keeps the URLs.

// A tall or wide image arrives as several slices, so a message holds up to 16
const MAX_IMAGES_PER_MESSAGE = 16;
const MAX_IMAGES_FOR_MODEL = 16;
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

const MAX_CSV_BYTES = 200 * 1024;
const CSV_MEDIA_TYPE = "text/csv";
// What a browser or a client may call a CSV file
const CSV_UPLOAD_TYPES = [CSV_MEDIA_TYPE, "text/plain", "application/vnd.ms-excel"];

/** True for an upload that is a text file: not empty, valid UTF-8, no NUL bytes */
const isCsvText = (bytes) => {
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.includes(0)) return false;
  try {
    new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
};

/** The ID an attachment URL names, or undefined for any other URL */
const attachmentID = (url) => {
  const match = typeof url === "string" ? URL_PATTERN.exec(url) : null;
  return match ? Number(match[1]) : undefined;
};

/**
 * Throws a 400 unless every file part is an upload in a user message, at most
 * 16 to a message.
 */
const checkImageParts = (messages) => {
  for (const message of messages) {
    const files = message.parts.filter(isFile);
    if (message.role !== "user" && files.length > 0)
      throw new ApiError(400, "Images must be uploaded first.");
    if (files.some((part) => attachmentID(part.url) === undefined))
      throw new ApiError(400, "Images must be uploaded first.");
    if (files.length > MAX_IMAGES_PER_MESSAGE)
      throw new ApiError(400, "At most 16 images per message.");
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

const SLICE_NAME = /^(.*) \((\d+) of (\d+)\)\.\w+$/;

/**
 * The line that goes before a slice of a cut image, or undefined for an image
 * that isn't one (a name without "(n of N)"). The model sees each slice's
 * shape, so the line names both directions rather than reading the image.
 * @param {string|undefined} filename - "<name> (2 of 6).png"
 */
const sliceNote = (filename) => {
  const match = SLICE_NAME.exec(filename ?? "");
  if (!match) return undefined;
  const [, name, number, count] = match;
  return `[${name}, part ${number} of ${count}: one image cut into overlapping parts, top to bottom if tall, left to right if wide; a row or column at an edge shows in both parts: count it once]`;
};

/**
 * The messages as the model gets them.
 * @param {Array} messages - UI messages whose file parts passed `checkImageParts`
 * @param {Map<number, {mediaType: string, data: Buffer}>} loaded - the
 *   newest attachments' bytes, by ID (an ID missing from it is no longer available)
 * @param {boolean} vision - false for a model that can't read images: then
 *   every image is text (a CSV is text to every model)
 */
const withModelImages = (messages, loaded, vision) => {
  const seeable = new Set(modelImageIDs(messages));
  const textPart = (text) => ({ type: "text", text });
  return messages.map((message) => ({
    ...message,
    parts: message.parts.flatMap((part) => {
      if (!isFile(part)) return [part];
      const id = attachmentID(part.url);
      if (!seeable.has(id))
        return [textPart(`[File attached earlier: ${part.filename ?? "file"}]`)];
      const image = loaded.get(id);
      if (!image) return [textPart("[A file that is no longer available]")];
      if (image.mediaType === CSV_MEDIA_TYPE)
        return [textPart(`Attached file ${part.filename ?? "file"}:\n${image.data.toString("utf8")}`)];
      if (!vision)
        return [textPart(`[File attached earlier: ${part.filename ?? "file"}]`)];
      const filePart = {
        type: "file",
        mediaType: image.mediaType,
        filename: part.filename,
        url: `data:${image.mediaType};base64,${image.data.toString("base64")}`,
      };
      // A slice of a cut image is told apart from a picture of its own
      const note = sliceNote(part.filename);
      return note ? [textPart(note), filePart] : [filePart];
    }),
  }));
};

module.exports = {
  MAX_CSV_BYTES,
  CSV_MEDIA_TYPE,
  CSV_UPLOAD_TYPES,
  sniffImageType,
  isCsvText,
  attachmentID,
  checkImageParts,
  allImageIDs,
  modelImageIDs,
  withModelImages,
};
