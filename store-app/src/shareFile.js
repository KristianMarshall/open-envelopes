// Hands a file from the budget's page (pageScript.js) to the phone's share
// sheet, where it can be saved or sent.
import { Directory, File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { safeFileName } from "./address";

export async function shareFile({ name, mimeType, base64 }) {
  // One file at a time: the last one shared is removed
  const folder = new Directory(Paths.cache, "shared");
  if (folder.exists) folder.delete();
  folder.create();
  const file = new File(folder, safeFileName(name));
  await file.write(base64, { encoding: "base64" });
  await Sharing.shareAsync(file.uri, { mimeType: mimeType || "application/octet-stream" });
}
