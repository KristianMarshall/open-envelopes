// Makes picked images small enough to upload (the server takes at most 2 MB
// each) and to send to a model without losing the text in them. An image that
// fits what the models read (short side at most 1568px, long side at most
// 2576px) is recompressed whole with browser-image-compression, on the main
// thread (its web worker would load the library from a CDN). A longer one (a
// long phone screenshot, a wide table) is cut along its long side into
// overlapping slices, each read at full size, and each uploaded as its own
// attachment named "<name> (2 of 6).png". The AssistantPanel's adapter calls
// `shrinkImages(files)` before `uploadAttachment`; it refuses a message that
// would hold more than MAX_SLICES files before anything is uploaded.
// `planShrink` and `planSlices` hold the decisions and are unit-tested.
import imageCompression from "browser-image-compression";
import { LIMITS, limitError } from "../utils/limits";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const MAX_SLICES = 16;

const MAX_SHORT_SIDE = 1568;
const MAX_LONG_SIDE = 2576;
// Claude's limit of about 3.6 megapixels (4,784 x 750)
const MAX_AREA = 4784 * 750;
const OVERLAP = 200;
// An image this much longer than a slice is scaled to fit one rather than cut
const MAX_EXTRA_SCALE = 1.25;

/**
 * @param {{ type: string, size: number }} file
 * @returns {{ skip: boolean }} skip: upload the file as it is (a GIF, which can't be recompressed without losing its frames)
 */
export const planShrink = ({ type, size }) => {
  if (!IMAGE_TYPES.includes(type)) {
    throw limitError("Only JPEG, PNG, WebP and GIF images can be attached.", LIMITS.picture);
  }
  if (type === "image/gif") {
    if (size > MAX_UPLOAD_BYTES) throw limitError("That image is larger than 2 MB.", LIMITS.fileTooBig);
    return { skip: true };
  }
  return { skip: false };
};

/**
 * How an image is delivered: whole (one slice, perhaps scaled down) or cut
 * along its long side into overlapping slices. Coordinates are in the scaled
 * image, in whole pixels.
 * @param {{ width: number, height: number }} size
 * @returns {{ scale: number, direction: "down" | "across", slices: { x: number, y: number, width: number, height: number }[] }}
 *   direction is how a cut image reads: top to bottom ("down") or left to right ("across")
 */
export const planSlices = ({ width, height }) => {
  const tall = height >= width;
  const short = tall ? width : height;
  const long = tall ? height : width;
  let scale = Math.min(1, MAX_SHORT_SIDE / short);
  const sliceLength = Math.min(
    MAX_LONG_SIDE,
    Math.floor(MAX_AREA / Math.round(short * scale)),
  );
  let longSide = Math.round(long * scale);
  if (longSide > sliceLength && longSide <= sliceLength * MAX_EXTRA_SCALE) {
    scale *= sliceLength / longSide;
    longSide = sliceLength;
  }
  const shortSide = Math.round(short * scale);
  const rect = (start, length) =>
    tall
      ? { x: 0, y: start, width: shortSide, height: length }
      : { x: start, y: 0, width: length, height: shortSide };
  const direction = tall ? "down" : "across";
  if (longSide <= sliceLength) return { scale, direction, slices: [rect(0, longSide)] };
  const slices = [];
  for (let start = 0; ; start += sliceLength - OVERLAP) {
    // The last slice is moved back to end at the edge
    if (start + sliceLength >= longSide) {
      slices.push(rect(longSide - sliceLength, sliceLength));
      break;
    }
    slices.push(rect(start, sliceLength));
  }
  return { scale, direction, slices };
};

const canvasBlob = (canvas, type, quality) =>
  new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Could not prepare the image."))),
      type,
      quality,
    ),
  );

const EXTENSIONS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** "<name> (2 of 6).png": the original name without its extension */
const sliceName = (file, blob, number, count) =>
  `${file.name.replace(/\.[^.]*$/, "")} (${number} of ${count}).${EXTENSIONS[blob.type]}`;

/** Slice `number` (from 1) as a file: the image's type at 0.85 quality, or JPEG at 0.9 when over 2 MB */
const cutSlice = async (file, bitmap, { scale, slices }, number) => {
  const { x, y, width, height } = slices[number - 1];
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas
    .getContext("2d")
    .drawImage(bitmap, x / scale, y / scale, width / scale, height / scale, 0, 0, width, height);
  let blob = await canvasBlob(canvas, file.type, 0.85);
  if (blob.size > MAX_UPLOAD_BYTES) blob = await canvasBlob(canvas, "image/jpeg", 0.9);
  if (blob.size > MAX_UPLOAD_BYTES) throw limitError("A slice of that image is larger than 2 MB.", LIMITS.fileTooBig);
  return new File([blob], sliceName(file, blob, number, slices.length), { type: blob.type });
};

/**
 * The files to upload for the picked ones: images are shrunk or sliced, other
 * files (CSV, GIF) kept as they are. Throws, before cutting anything, when the
 * result would be more than MAX_SLICES files.
 * @param {File[]} files
 * @returns {Promise<File[]>}
 */
export const shrinkImages = async (files) => {
  const plans = [];
  try {
    for (const file of files) {
      if (!file.type.startsWith("image/") || planShrink(file).skip) {
        plans.push({ file });
        continue;
      }
      const bitmap = await createImageBitmap(file);
      plans.push({ file, bitmap, plan: planSlices(bitmap) });
    }
    const count = plans.reduce((sum, { plan }) => sum + (plan ? plan.slices.length : 1), 0);
    if (count > MAX_SLICES) {
      throw limitError(
        `These images make ${count} slices; at most ${MAX_SLICES} fit in one message. Send fewer at a time.`,
        LIMITS.tooManyFiles,
      );
    }
    const result = [];
    for (const { file, bitmap, plan } of plans) {
      if (!plan) {
        result.push(file);
      } else if (plan.slices.length > 1) {
        for (let number = 1; number <= plan.slices.length; number++) {
          result.push(await cutSlice(file, bitmap, plan, number));
        }
      } else {
        // The type stays the same: a screenshot stays a PNG, a photo a JPEG or WebP
        const { width, height } = plan.slices[0];
        result.push(
          await imageCompression(file, {
            maxSizeMB: 1.5,
            maxWidthOrHeight: Math.max(width, height),
            initialQuality: 0.85,
            useWebWorker: false,
            fileType: file.type,
          }),
        );
      }
    }
    return result;
  } finally {
    for (const { bitmap } of plans) bitmap?.close();
  }
};
