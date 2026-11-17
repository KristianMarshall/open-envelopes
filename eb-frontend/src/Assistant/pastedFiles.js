// Which pasted files the chat composer takes, by the same rules as MUI X Chat's
// attach button: an accepted type, and no more than `maxFileCount` with the
// ones already attached. Rejections carry MUI's reasons, so the panel's
// `onAttachmentReject` handles both. Used by PasteImagesTextArea.

export function splitPastedFiles(files, { acceptedMimeTypes, maxFileCount }, attachedCount) {
  const accepted = [];
  const rejected = [];
  for (const file of files) {
    if (acceptedMimeTypes?.length && !acceptedMimeTypes.includes(file.type)) {
      rejected.push({ file, reason: "mime-type" });
    } else if (maxFileCount != null && attachedCount + accepted.length >= maxFileCount) {
      rejected.push({ file, reason: "file-count" });
    } else {
      accepted.push(file);
    }
  }
  return { accepted, rejected };
}
