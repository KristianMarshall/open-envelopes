// A file dragged from the computer onto the page. `dragging` is true while one
// is over the window, and `onFile(file)` gets it when it is dropped. Only while
// `enabled`. What handles a drop itself (the assistant's chat) keeps it.
import { useEffect, useRef, useState } from "react";

export default function useFileDrop(enabled, onFile) {
  const [dragging, setDragging] = useState(false);
  const onFileRef = useRef(onFile);
  useEffect(() => {
    onFileRef.current = onFile;
  });

  useEffect(() => {
    if (!enabled) return undefined;
    const hasFile = (event) => event.dataTransfer?.types.includes("Files");
    const onDragOver = (event) => {
      if (!hasFile(event)) return;
      const taken = event.defaultPrevented;
      event.preventDefault(); // else the browser would open the file
      setDragging(!taken);
    };
    // Leaving the window has no element it goes to
    const onDragLeave = (event) => {
      if (!event.relatedTarget) setDragging(false);
    };
    const onDrop = (event) => {
      setDragging(false);
      if (!hasFile(event) || event.defaultPrevented) return;
      event.preventDefault();
      const [file] = event.dataTransfer.files;
      if (file) onFileRef.current(file);
    };
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, [enabled]);

  return enabled && dragging;
}
