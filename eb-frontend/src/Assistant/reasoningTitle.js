// A short disclosure title for an Assistant reasoning part.
export const reasoningTitle = (text) => {
  const line = text.split(/\r?\n/).find((part) => part.trim())?.trim();
  if (!line) return "Thinking…";
  return line.replace(/^\*\*(.*?)\*\*$/, "$1").trim();
};
