const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const {
  sniffImageType,
  imageSize,
  isCsvText,
  attachmentID,
  checkImageParts,
  modelImageIDs,
  withModelImages,
} = require("../Assistant/modelImages");

const file = (id, filename = `p${id}.png`) => ({
  type: "file",
  mediaType: "image/png",
  filename,
  url: `/api/assistant/attachments/${id}`,
});
// file parts with IDs from..to, and those IDs
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => file(from + index));
const ids = (from, to) => Array.from({ length: to - from + 1 }, (_, index) => from + index);
const user = (...parts) => ({ id: "u", role: "user", parts: [{ type: "text", text: "hi" }, ...parts] });
const refused = (status, pattern) => (error) =>
  error instanceof ApiError && error.status === status && pattern.test(error.message);

test("the first bytes say what an image is", () => {
  assert.equal(sniffImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), "image/jpeg");
  assert.equal(sniffImageType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])), "image/png");
  assert.equal(sniffImageType(Buffer.from("GIF89a")), "image/gif");
  assert.equal(sniffImageType(Buffer.from("RIFF\0\0\0\0WEBPVP8 ")), "image/webp");
  assert.equal(sniffImageType(Buffer.from("RIFF\0\0\0\0WAVEfmt ")), undefined);
  assert.equal(sniffImageType(Buffer.from("plain text")), undefined);
  assert.equal(sniffImageType(Buffer.alloc(0)), undefined);
  assert.equal(sniffImageType(undefined), undefined);
  assert.equal(sniffImageType({}), undefined);
});

test("only an upload's URL names an attachment", () => {
  assert.equal(attachmentID("/api/assistant/attachments/12"), 12);
  for (const url of ["data:image/png;base64,AAAA", "https://x.test/a.png", "/api/assistant/attachments/1/x", "/api/assistant/attachments/", undefined])
    assert.equal(attachmentID(url), undefined, String(url));
});

test("file parts must be uploads in user messages, at most 16 each", () => {
  checkImageParts([user(...range(1, 16))]);
  assert.throws(() => checkImageParts([user({ ...file(1), url: "data:image/png;base64,AAAA" })]), refused(400, /uploaded first/));
  assert.throws(() => checkImageParts([user({ ...file(1), url: "https://x.test/a.png" })]), refused(400, /uploaded first/));
  assert.throws(
    () => checkImageParts([{ id: "a", role: "assistant", parts: [file(1)] }]),
    refused(400, /uploaded first/),
  );
  assert.throws(() => checkImageParts([user(...range(1, 17))]), refused(400, /At most 16/));
});

test("the model sees the newest 16 images of the conversation", () => {
  const messages = [user(file(1), file(2)), user(file(3)), user(...range(4, 17))];
  assert.deepEqual(modelImageIDs(messages), ids(2, 17));
  assert.deepEqual(modelImageIDs([user(file(7), file(7))]), [7]);
});

const loaded = (...ids) =>
  new Map(ids.map((id) => [id, { mediaType: "image/jpeg", data: Buffer.from(`B${id}`) }]));

test("newest images become data, older ones and missing ones text", () => {
  const messages = [user(file(1), file(2)), user(file(3)), user(file(4), file(5), ...range(6, 18))];
  const [first, , last] = withModelImages(messages, loaded(3, 4), true);
  assert.deepEqual(first.parts.slice(1), [
    { type: "text", text: "[File attached earlier: p1.png]" },
    { type: "text", text: "[File attached earlier: p2.png]" },
  ]);
  assert.deepEqual(last.parts.slice(1, 3), [
    { type: "file", mediaType: "image/jpeg", filename: "p4.png", url: `data:image/jpeg;base64,${Buffer.from("B4").toString("base64")}` },
    { type: "text", text: "[A file that is no longer available]" },
  ]);
  // The messages themselves are untouched
  assert.equal(messages[0].parts[1].url, "/api/assistant/attachments/1");
});

test("a model without vision gets every image as text", () => {
  const [message] = withModelImages([user(file(1))], loaded(1), false);
  assert.deepEqual(message.parts[1], { type: "text", text: "[File attached earlier: p1.png]" });
});

test("a CSV is a text file: UTF-8, no NUL bytes, not empty", () => {
  assert.equal(isCsvText(Buffer.from("date,amount\n2022-12-01,5.00\n")), true);
  assert.equal(isCsvText(Buffer.from("café,1\n")), true);
  assert.equal(isCsvText(Buffer.from([0x61, 0x00, 0x62])), false);
  assert.equal(isCsvText(Buffer.from([0xff, 0xfe, 0x61])), false);
  assert.equal(isCsvText(Buffer.alloc(0)), false);
  assert.equal(isCsvText("text"), false);
  assert.equal(isCsvText(undefined), false);
});

const csv = (id, filename = `s${id}.csv`) => ({
  type: "file",
  mediaType: "text/csv",
  filename,
  url: `/api/assistant/attachments/${id}`,
});

test("a CSV reaches every model as text, counted with the images", () => {
  const rows = new Map([[3, { mediaType: "text/csv", data: Buffer.from("a,b\n1,2") }]]);
  for (const vision of [true, false]) {
    const [message] = withModelImages([user(csv(3))], rows, vision);
    assert.deepEqual(message.parts[1], { type: "text", text: "Attached file s3.csv:\na,b\n1,2" });
  }
  // The newest 16 attachments of both kinds; an older CSV is a line of text
  const messages = [user(csv(1), file(2)), user(csv(3), ...range(4, 17))];
  assert.deepEqual(modelImageIDs(messages), ids(2, 17));
  const [first] = withModelImages(messages, rows, true);
  assert.deepEqual(first.parts[1], { type: "text", text: "[File attached earlier: s1.csv]" });
  assert.deepEqual(withModelImages([user(csv(9))], new Map(), true)[0].parts[1], {
    type: "text",
    text: "[A file that is no longer available]",
  });
});

// The first bytes of a PNG of this size (signature, then the IHDR chunk's size and type)
const pngOf = (width, height) => {
  const bytes = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(bytes);
  bytes.writeUInt32BE(13, 8);
  bytes.write("IHDR", 12, "latin1");
  bytes.writeUInt32BE(width, 16);
  bytes.writeUInt32BE(height, 20);
  return bytes;
};

test("a header says an image's size", () => {
  assert.deepEqual(imageSize(pngOf(1080, 2576)), { width: 1080, height: 2576 });
  // JPEG: SOI, an APP0 segment, then a start-of-frame marker
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0x0a, 0x00, 0x04, 0x38, 3]);
  assert.deepEqual(imageSize(jpeg), { width: 1080, height: 2560 });
  assert.equal(imageSize(Buffer.from("plain text")), undefined);
});

test("each slice of a cut image is introduced by what it is part of", () => {
  const slices = new Map([
    [1, { mediaType: "image/png", data: pngOf(1080, 2576) }],
    [2, { mediaType: "image/png", data: pngOf(2576, 1000) }],
  ]);
  const [message] = withModelImages([user(file(1, "list (2 of 6).png"))], slices, true);
  assert.equal(message.parts.length, 3);
  assert.deepEqual(message.parts[1], {
    type: "text",
    text: "[list, part 2 of 6: one tall image cut top to bottom; the parts overlap, so a row at an edge shows in both: count it once]",
  });
  assert.equal(message.parts[2].type, "file");
  assert.equal(message.parts[2].filename, "list (2 of 6).png");

  const [wide] = withModelImages([user(file(2, "table (1 of 3).png"))], slices, true);
  assert.match(wide.parts[1].text, /^\[table, part 1 of 3: one wide image cut left to right;.*a column at an edge/);

  // An image without "(n of N)" gets no line
  const [plain] = withModelImages([user(file(1, "plain.png"))], slices, true);
  assert.deepEqual(plain.parts.map((part) => part.type), ["text", "file"]);
  // A model without vision gets the usual line of text only
  const [blind] = withModelImages([user(file(1, "list (2 of 6).png"))], slices, false);
  assert.deepEqual(blind.parts[1], { type: "text", text: "[File attached earlier: list (2 of 6).png]" });
});
