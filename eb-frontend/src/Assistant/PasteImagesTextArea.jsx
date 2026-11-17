// The chat composer's text area, which also takes pasted images (a screenshot
// or an image copied in the browser). MUI X Chat only adds files from its
// attach button, so AssistantPanel passes this as the `composerInput` slot:
// pasted files go through the same rules (`features.attachments`) and the same
// `addAttachment` as the button's. Pasted text is pasted as usual.
import { ChatComposerTextArea, useComposerContext } from "#mui-x/chat";
import { splitPastedFiles } from "./pastedFiles";

export default function PasteImagesTextArea({ onPaste, ...props }) {
  const composer = useComposerContext();
  const config = composer.attachmentConfig;

  const pasteFiles = (event) => {
    onPaste?.(event);
    const files = Array.from(event.clipboardData?.files ?? []);
    // Attachments off (a model without vision) or nothing but text
    if (!config || files.length === 0) return;
    // Text copied with the image (a page's selection) still goes in the field
    if (!event.clipboardData.getData("text/plain")) event.preventDefault();
    const { accepted, rejected } = splitPastedFiles(
      files,
      config,
      composer.attachments.length,
    );
    if (rejected.length > 0) config.onAttachmentReject?.(rejected);
    accepted.forEach(composer.addAttachment);
  };

  return <ChatComposerTextArea {...props} onPaste={pasteFiles} />;
}
