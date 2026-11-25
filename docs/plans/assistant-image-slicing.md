# Long screenshots in the assistant: slicing

**Status: planned, not started (2026-11-24).** Open questions at the end.

## Why

A long screenshot (a bank's transaction list scrolled to the end) reaches
the model unreadable. `shrinkImage` caps the long edge at 1568px, so a
1080×12,500 phone screenshot becomes 135×1568 and its text about 3px
high. Example: a CIBC MasterCard list from Nov 4 to Nov 23.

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

A tall image is cut, in the browser before upload, into slices the model
reads without scaling. Each slice is uploaded as its own attachment, so the
storage, the chat route and the saved conversations stay as they are.

### Slicing (frontend, `Assistant/shrinkImage.js`)

`shrinkImage(file)` returns a list of files instead of one.

1. **Width:** scaled down to at most 1568px (a phone screenshot, 1080 wide,
   is left alone; a desktop one at 1920 or 2560 is scaled).
2. **Slice height** from the width: at most 2576px and at most
   4784 × 750 pixels in area (Claude's limit, about 3.6 MP). For a 1080
   wide screenshot that is 2576px; for 1568 wide, about 2280px.
3. **An image that fits** (after the width cap) is one file, as today, with
   the long-edge cap raised from 1568 to 2576.
4. **A taller one is cut** into slices. Each cut is moved up to the
   quietest pixel row in the last 15% of the slice (the row whose pixels
   vary least: the gap between two list rows), so no row of text is cut in
   half and no row appears in two slices. With no quiet row (a photo), the
   cut stays where it was.
5. **Format:** a PNG stays PNG, a JPEG or WebP stays as it was at 0.85
   quality. A slice over 2 MB (unlikely for a screenshot) is re-encoded as
   JPEG at 0.9; it is never scaled down further, which is what blurs.
6. **Names:** `<name> (2 of 6).png`, so the bubble and the model know the
   slices belong together.
7. GIFs are left alone (as today).

Built-in APIs only: `createImageBitmap` and a canvas for the cuts
(Chromium's canvas takes 40,000px tall at 1080 wide), and
`browser-image-compression` as today for an image that fits. The decisions
(sizes, cut rows) go in pure functions with unit tests beside
`planShrink`: `planSlices({ width, height })` and `quietestRow(rowScores)`.

### Limits

- The composer still takes **4 files** per message (what the user picks).
- After slicing, a message holds at most **16 image parts** (about 40,000px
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
  16 large slices, is about 75K tokens.

### What the model is told

`withModelImages` puts a text part before each slice:
`[screenshot.png, part 2 of 6: the parts are one tall image, top to bottom, cut between rows]`.
It reads the `(n of N)` in the file name; an image without one gets no
text. One line in the system prompt says the same for long screenshots:
read the parts in order as one list, and a row that looks cut belongs to
the next part.

### The bubble (`ImagePartRenderer.jsx`)

Today each image is full width, up to 240px high. Six slices of a tall
screenshot would be six thin strips stacked. Slices are shown smaller
(up to 160px high) and side by side when the bubble's part container can
wrap; a click still opens a slice full size. Checked on the cover screen.

## Tests

- Unit (frontend): `planSlices` (a picture that fits, a 1080×12,500 phone
  screenshot, a 2560 wide desktop one, exactly one slice tall, more than
  16 slices) and `quietestRow` (a gap, no gap) in `shrinkImage.test.js`.
- Unit (backend): the slice text parts and the limit of 16 in
  `test/assistantImages.test.js`.
- API: the refusal of 17 image parts in `specs/api.spec.js` ("assistant
  images"), without inserting rows, as the current refusal of 5 does.
- Interaction: attach a tall PNG fixture (white with dark bars every 100px,
  about 1080×6000, a few KB) and see 3 slices in the bubble and the mock's
  "I see 3 image(s)." (`@assistant`, beside the images test).

## Docs

AGENTS.md "Images and CSV files" (slices, the limit of 16, the text
parts), `docs/features/assistant/images.md` (limits), and a sentence in
the user guide's assistant section: long screenshots are fine.

## Effort

About half a day, one Sonnet subagent (contained, follows the images
code), in three commits:

1. Slicing and its unit tests (`shrinkImage.js`, the adapter's limit).
2. Backend limit and text parts, prompt line, unit and API tests.
3. Bubble, interaction test, docs.

## Open questions (recommended answer first)

1. **Where to cut:** at the quietest row near the cut, no overlap
   (recommended: a transaction never shows in two slices, so the model
   can't import it twice), or a fixed overlap of about 100px (simpler,
   but the model has to spot the repeated rows).
2. **The limit:** 16 slices per message and for the model (recommended),
   or count pictures (4 pictures, any number of slices: needs the backend
   to group parts by name).
3. **Ordinary images up to 2576px** instead of 1568 (recommended: receipts
   and photos read better; up to about 3 times the tokens for a large
   photo), or keep 1568 for them.
4. **Past 16 slices** (longer than about 40,000px): refuse and ask for
   fewer at a time (recommended), or shrink the width until it fits (text
   gets smaller again).
5. **Other providers** (an OpenAI-compatible model, Azure): the same slices
   (recommended; OpenAI scales a 1080×2576 slice to 768×1831, about 70%,
   still readable for phone text; check with your Azure model once built),
   or smaller slices per provider.
