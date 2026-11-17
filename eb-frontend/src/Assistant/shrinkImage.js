// Makes a picked image small enough to upload (the server takes at most 2 MB)
// and to send to a model: the long edge is cut to 1568px (what the models
// read anyway) and the file recompressed with browser-image-compression, on
// the main thread (its web worker would load the library from a CDN). The
// AssistantPanel's adapter calls `shrinkImage(file)` for each attachment
// before `uploadAttachment`.
// `planShrink` holds the decisions and is unit-tested.
import imageCompression from "browser-image-compression";

export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

/**
 * @param {{ type: string, size: number }} file
 * @returns {{ skip: boolean }} skip: upload the file as it is (a GIF, which can't be recompressed without losing its frames)
 */
export const planShrink = ({ type, size }) => {
  if (!IMAGE_TYPES.includes(type)) {
    throw new Error("Only JPEG, PNG, WebP and GIF images can be attached.");
  }
  if (type === "image/gif") {
    if (size > MAX_UPLOAD_BYTES) throw new Error("That image is larger than 2 MB.");
    return { skip: true };
  }
  return { skip: false };
};

/** @param {File} file @returns {Promise<File>} */
export const shrinkImage = async (file) => {
  if (planShrink(file).skip) return file;
  // The type stays the same: a screenshot stays a PNG, a photo a JPEG or WebP
  return imageCompression(file, {
    maxSizeMB: 1.5,
    maxWidthOrHeight: 1568,
    initialQuality: 0.85,
    useWebWorker: false,
    fileType: file.type,
  });
};
