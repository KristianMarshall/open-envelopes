# Large screenshots in the assistant: slicing

**Status: shipped on `dev` (2.26.0, 2026-11-25).** Questions answered
2026-11-24 (see "Decisions"). How it works now is in `AGENTS.md`
("Images and CSV files").

## Why

A long screenshot (a bank's transaction list scrolled to the end) reaches
the model unreadable. `shrinkImage` caps the long edge at 1568px, so a
1080×12,500 phone screenshot becomes 135×1568 and its text about 3px
high. Example: a CIBC MasterCard list from Nov 4 to Nov 23. A very wide
screenshot (a statement table, an ultra-wide desktop) has the same problem
on its other side.

Less compression or a larger upload limit doesn't help:

- Screenshots stay PNG, which is lossless; the detail is lost by scaling,
  not by compression.
- The models scale down too. Current Claude models read up to 2576px on the
  long edge and about 3.6 megapixels (4,784 image tokens); anything larger
  is scaled to fit. Raising our cap to 2576 still delivers the example at
  about 220px wide. OpenAI's models fit an image in 2048×2048, then scale
  its short side to 768.

The model needs the screenshot in pieces it can read at full size, as a
person scrolls through it.

## What changes

A large image is cut, in the browser before upload, into overlapping
slices the model reads without scaling. Each slice is uploaded as its own
attachment, so the storage, the chat route and the saved conversations
stay as they are.

### Slicing (frontend, `Assistant/shrinkImage.js`)

`shrinkImage(file)` returns a list of files instead of one. One rule
covers tall, wide and ordinary images:

1. **Short side:** scaled down to at most 1568px. A phone screenshot (1080
   wide) and a wide one less than 1568 high are left alone; a 2560 wide
   desktop page is scaled to 0.61, a 12 MP photo to about 0.5.
2. **Slice size:** a slice spans the whole short side; along the long side
   it is at most 2576px and at most 4784 × 750 pixels in area (Claude's
   limit, about 3.6 MP). 1080 wide gives slices 2576 long; 1568 wide about
   2288.
3. **An image that fits in one slice** is one file, as today (the long-edge
   cap goes from 1568 to 2576). So does one that would fit if scaled down by
   at most 1.25 more: it is scaled rather than cut into a full slice and a
   sliver.
4. **A longer one is cut** along its long side into a strip of slices:
   top to bottom for a tall image, left to right for a wide one. Slices
   overlap by 200px (more than a row of a phone list at 1080 wide, so every
   row is whole in at least one slice). The last slice is moved back to end
   at the image's edge, so it is full size and overlaps more.
5. **Format:** a PNG stays PNG, a JPEG or WebP stays as it was at 0.85
   quality. A slice over 2 MB (unlikely for a screenshot) is re-encoded as
   JPEG at 0.9; it is never scaled down further, which is what blurs.
6. **Names:** `<name> (2 of 6).png`, so the bubble and the model know the
   slices belong together.
7. GIFs are left alone (as today).

Built-in APIs only: `createImageBitmap` and a canvas for the cuts
(Chromium's canvas takes 40,000px tall at 1080 wide), and
`browser-image-compression` as today for an image that fits. The sizes and
cut positions are a pure function with unit tests beside `planShrink`:
`planSlices({ width, height })` returns the scale, the direction and each
slice's rectangle.

### Limits

- The composer still takes **4 files** per message (what the user picks).
- After slicing, a message holds at most **16 image parts** (about 37,000px
  of phone screenshot). The adapter in `AssistantPanel.jsx` checks the total
  before uploading and refuses with "These images make 20 slices; at most 16
  fit in one message. Send fewer at a time." Nothing is uploaded then.
- The backend (`Assistant/modelImages.js`): `MAX_IMAGES_PER_MESSAGE` and
  `MAX_IMAGES_FOR_MODEL` from 4 to 16, so the model sees the newest 16
  image parts (older ones become `[File attached earlier: <name>]`, as
  today). The 400's text changes to "At most 16 images per message."
- Cost: a 1080×2576 slice is about 3,700 tokens, so the example (6 slices)
  is about 22K input tokens, 4 to 9 cents on Sonnet 5.5 or Opus 5.5, and
  a tenth of that on later turns from the prompt cache. The worst case,
  16 large slices, is about 75K tokens. Ordinary photos up to 2576px cost up
  to about 3 times what they did at 1568.

### What the model is told

`withModelImages` puts a text part before each slice:
`[screenshot, part 2 of 6: one image cut into overlapping parts, top to bottom if tall, left to right if wide; a row or column at an edge shows in both parts: count it once]`.
It reads the `(n of N)` in the file name. The line names both directions
rather than reading each slice's size from its header: the model sees the
shape itself, and the backend needs no image parser. An image without
`(n of N)` gets no text. One line in
the system prompt says the same: read the parts in order as one picture,
and don't count or import a row twice where the parts overlap.

### The bubble (`ImagePartRenderer.jsx`)

Today each image is full width, up to 240px high. Six slices of a tall
screenshot would be six thin strips stacked. Slices are shown smaller (up
to 160px high) and side by side when the bubble's part container can wrap;
a click still opens a slice full size. Checked on the cover screen.

## Tests

- Unit (frontend), `planSlices` in `shrinkImage.test.js`: an image that
  fits; one that fits after a small extra scale; a 1080×12,500 phone
  screenshot (6 slices, 200px overlap, the last one ending at the edge);
  a 6000×1000 wide one (left to right); a 2560×8000 desktop page (scaled,
  then cut); a 12 MP photo (one image); more than 16 slices.
- Unit (backend): the slice text parts (both directions) and the limit of
  16 in `test/assistantImages.test.js`.
- API: the refusal of 17 image parts in `specs/api.spec.js` ("assistant
  images"), without inserting rows, as the current refusal of 5 does.
- Interaction: attach a tall PNG fixture (white with dark bars every 100px,
  about 1080×6000, a few KB) and see 3 slices in the bubble and the mock's
  "I see 3 image(s)." (`@assistant`, beside the images test).

## Docs

AGENTS.md "Images and CSV files" (slices, the limit of 16, the text
parts), `docs/features/assistant/images.md` (limits), and a sentence in
the user guide's assistant section: long and wide screenshots are fine.

## Effort

About half a day, one Sonnet subagent (contained, follows the images
code), in three commits:

1. Slicing and its unit tests (`shrinkImage.js`, the adapter's limit).
2. Backend limit and text parts, prompt line, unit and API tests.
3. Bubble, interaction test, docs.

## Decisions (2026-11-24)

1. **Overlap, not cuts at blank rows:** screenshots can be wide or anything
   else, not only lists, so a fixed overlap (200px) works for all of them.
   The model is told to count a row in the overlap once.
2. **16 slices** per message and for the model, not a count of pictures.
3. **Ordinary images up to 2576px** instead of 1568.
4. **Past 16 slices:** refused, with a message to send fewer at a time.
5. **Other providers** (OpenAI-compatible, Azure) get the same slices;
   check with the Azure model once built.
