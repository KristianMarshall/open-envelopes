# Images in the budget assistant

**Status: shipped** (2.19.0). Summary in AGENTS.md, "Images and CSV files".

Plan, 16 Nov 2026. Built in v2.19.0 (17 Nov 2026); AGENTS.md ("Images" under
"Budget assistant") describes the code.

## Goal

The user can attach images to a chat message (a receipt, a bill, a
screenshot of a bank page) and the assistant reads them. The main use is
"add this receipt as a transaction", which the existing write tools and
the Approve card already handle, so no new tools are needed.

## What the libraries already do

- **MUI X Chat** has an attach button, a draft list with previews and
  image parts in messages. The panel turns it off today
  (`features.attachments: false` in `AssistantPanel.jsx`). The adapter's
  `sendMessage` receives the drafts as `attachments`
  (`ChatDraftAttachment`: `{ localId, file, previewUrl, status }`).
- **AI SDK** `useChat`'s `sendMessage({ text, files })` adds `file` parts
  (`{ type: "file", mediaType, url, filename }`) to the user message, and
  `convertToModelMessages` turns them into image inputs for the model.
- **Models:** Claude and Azure's GPT models read images. A local
  Ollama model may not (see "Models without vision").

## The problem with plain base64

The easy way is a `data:` URL in each file part. That has three costs:

1. Every chat request sends the whole conversation, so each image is
   uploaded again with every later message (and the body limit is 1 MB).
2. The saved conversation is one JSON text column, so the images sit in
   it as base64 (a third larger than the file) and are read back on every
   open.
3. The model is charged for every image on every turn.

## Recommendation: upload once, refer by URL, inline only the newest

A hybrid: images are stored once, by themselves, and the conversation
holds only short references. The backend puts the bytes back in just
before calling the model, and only for the newest few images.

1. **Shrink in the browser.** Before uploading, scale the image so its
   long edge is at most 1568px (Claude scales larger images down to that
   anyway, so more pixels only cost upload time) and re-encode it as JPEG
   at about 0.85 quality: a phone photo of 4–8 MB becomes about
   200–400 KB. PNG screenshots stay PNG if they are smaller that way.
2. **Upload once.** `POST /api/assistant/attachments` with the image as
   the raw body (`Content-Type: image/jpeg|png|webp|gif`), parsed by
   `express.raw({ type: [...], limit: "2mb" })` on that route only. It
   answers `{ id, url, mediaType }`. A raw image body is not something
   another site's form can send without a CORS preflight, so the rule
   about JSON-only bodies (see "Authentication" in AGENTS.md) still
   holds; no multipart parser.
3. **Refer by URL.** The message's file part is
   `{ type: "file", mediaType, filename, url: "/api/assistant/attachments/<id>" }`.
   Chat requests and the saved conversation carry that short URL, not the
   bytes. The bubble shows the image with a plain `<img src>`: it is the
   same origin, so the session cookie applies.
4. **Inline only the newest.** In the chat route, next to
   `historyForModel`, a new `attachmentsForModel(messages, userID)` loads
   the newest 4 images of the conversation (always including the last
   message's) and swaps their URLs for `data:` URLs. Older images become a
   text part, `[Image attached earlier: receipt.jpg]`, so the model knows
   one was there; the user can attach it again if needed. Anthropic's
   prompt caching makes re-sending those 4 cheap.
5. **Refuse anything else.** The chat route accepts only file parts whose
   URL is one of the user's own attachments (a scoped query, so another
   user's ID answers 400) and refuses `data:` and outside URLs, so request
   bodies stay small and the backend never fetches a URL a client chose.

### Where the bytes live

Table `assistantAttachment` (new migration): `attachmentID`, `userID`,
`attachmentConversationID` (null until a chat message uses it),
`attachmentMediaType`, `attachmentName`, `attachmentData` (`MEDIUMBLOB`,
up to 16 MB, ample for 2 MB), `attachmentCreated`. Like the other
assistant tables it uses `querySql`, is scoped to `req.user.userID` and
sends no SSE events.

The database rather than files on disk: backups already include it, a
conversation's delete can delete its images in the same query, and it
needs no new Docker volume or Portainer setting. At about 300 KB per
image, a few hundred images is under 100 MB.

- `GET /api/assistant/attachments/:id` serves the bytes with their
  media type and `Cache-Control: private, max-age=31536000, immutable`
  (an attachment never changes). helmet already sends `nosniff`.
- When a chat request arrives, the attachments its messages use that
  have no conversation yet get the conversation's ID.
- Deleting a conversation deletes its attachments.
- Images uploaded but never sent (the user removed the draft or closed
  the tab): each upload also deletes that user's unclaimed attachments
  older than a day. No timer is needed.

## Models without vision

The model list has no "reads images" flag today. Options:

- **A (recommended):** a `modelVision` flag on `assistantModel`
  (default on, an "Accepts images" switch in the provider dialog; the
  `.env` model is treated as on). The attach button is hidden for a model
  without it, and the route turns that model's image parts into the
  "[Image attached earlier]" text.
- B: no flag; a model that refuses images fails with the provider's
  error, which the panel now shows ("The assistant failed: ...").

## Shrinking: library or browser APIs

- **`browser-image-compression`** (widely used, MIT, about 50 KB): one
  call with `maxWidthOrHeight` and `maxSizeMB`, handles EXIF orientation,
  runs in a worker. A new dependency, so it needs your OK.
- **Built-in APIs**: `createImageBitmap` (applies EXIF orientation by
  default in current browsers), an `OffscreenCanvas` and
  `convertToBlob({ type: "image/jpeg", quality })`, about 25 lines in
  `Assistant/shrinkImage.js` with a unit test of the size arithmetic.

Either works; the library is the "use the common library" choice, the
built-in one avoids a dependency. HEIC (iPhone photos) decodes only in
Safari; the Fold saves JPEG, so the first version refuses HEIC with a
message.

## Limits

- Since slicing was added: a large screenshot is cut into overlapping slices (see
  `docs/plans/assistant-image-slicing.md`), each its own upload. The
  composer takes 4 picked files, a message holds at most 16 files after
  slicing and the model sees the newest 16 (the server answers 400 above
  that), 2 MB each. Ordinary images are scaled to 2576px on the long edge
  instead of 1568.
- The chat's JSON limit (1 MB then, 5 MB since 2.20.4) didn't need raising for images: the messages carry URLs only.
- Uploads fall under the app's general rate limit, not the chat's own:
  an upload costs no model tokens.
- The server stores the type it reads from the file's first bytes, not
  the `Content-Type` the browser claims.
- An image the conversation names but the user no longer has (its
  conversation was deleted) becomes the text
  `[An image that is no longer available]`, so the conversation can
  still continue.

## Known limits

- Pasting an image into the text box (v2.19.1) is ours: MUI X Chat only
  takes files from its attach button. `PasteImagesTextArea.jsx` applies the
  same type and count rules and calls the composer's `addAttachment`.

- A failed shrink or upload clears the composer (MUI X Chat empties it
  when the message is sent), so the user picks the images and types the
  text again; the alert says what went wrong.
- Shrinking runs on the main thread: browser-image-compression's web
  worker loads the library from a CDN, which a private app shouldn't do.

## Not in scope

- PDFs (statements). The same pieces would carry them later; Claude reads
  PDFs, most other models don't.
- MCP: an outside agent sends its own images to its own model.
- Images in assistant replies (charts are already `show_chart`).

## Steps

1. **Backend storage and routes:** migration, `AssistantAttachment.queries.js`,
   `Routes/AssistantAttachments.route.js` (upload, get), conversation
   delete removes attachments, unit tests for the body checks.
2. **Chat route:** refuse foreign file URLs, `attachmentsForModel`
   (pure part unit-tested like `historyForModel`), claim attachments on
   save.
3. **Frontend:** turn on `features.attachments`, shrink and upload in the
   adapter's `sendMessage` before `chat.sendMessage({ text, files })`,
   show image parts in bubbles (`toMuiMessages.js`), an error alert for a
   refused file. Check the composer's previews (`blob:` URLs) against the
   frontend's CSP.
4. **Vision flag** (if option A): migration column, provider dialog
   switch, `GET /api/assistant` reports it per model, picker hides the
   attach button.
5. **Mock model and tests:** the mock answers a message with an image
   with "I see 1 image."; `specs/api.spec.js` for the upload refusals
   (type, size, another user's ID, a `data:` URL in a chat) without
   inserting rows; one `@assistant` interaction test that attaches a
   small PNG, sees it in the bubble, reloads and sees it again; a panel
   screenshot with an image.
6. **AGENTS.md:** a short "Images" bullet under "Budget assistant".

Estimate: about a day.

## Decisions (16 Nov 2026)

1. The hybrid above (upload once, refer by URL, inline the newest 4).
2. The vision flag, option A ("Accepts images" per model).
3. `browser-image-compression` for shrinking (new dependency approved).

## How other chat apps do it

A model keeps nothing between calls, so an app whose model still sees an
earlier image has sent it again with that turn. ChatGPT and Claude.ai
keep a conversation's images in the context for every later turn; what
they save is the upload (the image is stored once and referred to by an
ID, like Anthropic's Files API or OpenAI's stored responses) and the
price (prompt caching bills a repeated prefix at about a tenth). Agent
tools such as Claude Code keep images until the context is compacted.
Our plan does the same, except that only the newest 4 are sent, as a cost
guard for a self-hosted app paying per token.
