// Uploads one image or CSV file for a chat message: the raw bytes go in the body (the
// name in the query), and the answer is the file part the message carries.
// fetchWrapper only sends JSON, so this does its own fetch and treats errors
// the way it does (an ApiError with the server's message; a 401 means signed out).
import ApiError from "../utils/ApiError";
import { apiUrl, fetchOrUnreachable, notifySignedOut, unreachableError } from "../utils/api";
import { isUnreachableAnswer } from "../utils/unreachable";
import { tabId } from "../utils/tabId";
import { LIMITS, refusedKind } from "../utils/limits";

// What a browser may call a CSV file (Windows says application/vnd.ms-excel)
export const CSV_TYPES = ["text/csv", "text/plain", "application/vnd.ms-excel"];

/**
 * @param {File} file - an already shrunk image, or a CSV file as it is
 * @returns {Promise<{ type: "file", mediaType: string, filename: string, url: string }>}
 */
export const uploadAttachment = async (file) => {
  const response = await fetchOrUnreachable(
    apiUrl(`assistant/attachments?name=${encodeURIComponent(file.name)}`),
    {
      method: "POST",
      headers: { "Content-Type": file.type, "x-tab-id": tabId },
      body: file,
      credentials: "include",
    },
  );
  let json = null;
  try {
    json = await response.json();
  } catch {
    // no JSON body: the status says what happened
  }
  if (!response.ok) {
    if (isUnreachableAnswer(response.status, json)) throw unreachableError();
    json ??= {};
    if (response.status === 401) notifySignedOut();
    const error = new ApiError(
      response.status,
      json.error || `Uploading the file failed (${response.status}).`,
    );
    if (response.status === 413) error.limit = LIMITS.fileTooBig;
    // What it holds isn't what its type says
    if (response.status === 400) error.limit = refusedKind(file);
    throw error;
  }
  return {
    type: "file",
    mediaType: json.mediaType,
    filename: json.filename,
    url: json.url,
  };
};
