const test = require("node:test");
const assert = require("node:assert/strict");
const ApiError = require("../utils/ApiError");
const {
  sniffImageType,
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

test("file parts must be uploads in user messages, at most 4 each", () => {
  checkImageParts([user(file(1), file(2), file(3), file(4))]);
  assert.throws(() => checkImageParts([user({ ...file(1), url: "data:image/png;base64,AAAA" })]), refused(400, /uploaded first/));
  assert.throws(() => checkImageParts([user({ ...file(1), url: "https://x.test/a.png" })]), refused(400, /uploaded first/));
  assert.throws(
    () => checkImageParts([{ id: "a", role: "assistant", parts: [file(1)] }]),
    refused(400, /uploaded first/),
  );
  assert.throws(() => checkImageParts([user(file(1), file(2), file(3), file(4), file(5))]), refused(400, /At most 4/));
});

test("the model sees the newest 4 images of the conversation", () => {
  const messages = [user(file(1), file(2)), user(file(3)), user(file(4), file(5))];
  assert.deepEqual(modelImageIDs(messages), [2, 3, 4, 5]);
  assert.deepEqual(modelImageIDs([user(file(7), file(7))]), [7]);
});

const loaded = (...ids) =>
  new Map(ids.map((id) => [id, { mediaType: "image/jpeg", base64: `B${id}` }]));

test("newest images become data, older ones and missing ones text", () => {
  const messages = [user(file(1), file(2)), user(file(3)), user(file(4), file(5))];
  const [first, , last] = withModelImages(messages, loaded(2, 3, 4), true);
  assert.deepEqual(first.parts.slice(1), [
    { type: "text", text: "[Image attached earlier: p1.png]" },
    { type: "file", mediaType: "image/jpeg", filename: "p2.png", url: "data:image/jpeg;base64,B2" },
  ]);
  assert.deepEqual(last.parts.slice(1), [
    { type: "file", mediaType: "image/jpeg", filename: "p4.png", url: "data:image/jpeg;base64,B4" },
    { type: "text", text: "[An image that is no longer available]" },
  ]);
  // The messages themselves are untouched
  assert.equal(messages[0].parts[1].url, "/api/assistant/attachments/1");
});

test("a model without vision gets every image as text", () => {
  const [message] = withModelImages([user(file(1))], loaded(1), false);
  assert.deepEqual(message.parts[1], { type: "text", text: "[Image attached earlier: p1.png]" });
});
