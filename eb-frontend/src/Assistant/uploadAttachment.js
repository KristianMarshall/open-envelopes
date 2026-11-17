// Uploads one image for a chat message: the raw bytes go in the body (the
// name in the query), and the answer is the file part the message carries.
// fetchWrapper only sends JSON, so this does its own fetch and treats errors
// the way it does (an ApiError with the server's message; a 401 means signed out).
import ApiError from "../utils/ApiError";
import { apiUrl, notifySignedOut } from "../utils/api";
import { tabId } from "../utils/tabId";

/**
 * @param {File} file - an already shrunk image
 * @returns {Promise<{ type: "file", mediaType: string, filename: string, url: string }>}
 */
export const uploadAttachment = async (file) => {
  const response = await fetch(
    apiUrl(`assistant/attachments?name=${encodeURIComponent(file.name)}`),
    {
      method: "POST",
      headers: { "Content-Type": file.type, "x-tab-id": tabId },
      body: file,
      credentials: "include",
    },
  );
  let json = {};
  try {
    json = await response.json();
  } catch {
    // no JSON body: the status says what happened
  }
  if (!response.ok) {
    if (response.status === 401) notifySignedOut();
    throw new ApiError(
      response.status,
      json.error || `Uploading the image failed (${response.status}).`,
    );
  }
  return {
    type: "file",
    mediaType: json.mediaType,
    filename: json.filename,
    url: json.url,
  };
};
