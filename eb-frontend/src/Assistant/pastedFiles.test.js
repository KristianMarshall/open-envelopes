import { expect, test } from "vitest";
import { splitPastedFiles } from "./pastedFiles";

const file = (type) => ({ type });
const config = { acceptedMimeTypes: ["image/png", "image/jpeg"], maxFileCount: 4 };

test("images of an accepted type are taken", () => {
  const png = file("image/png");
  expect(splitPastedFiles([png], config, 0)).toEqual({ accepted: [png], rejected: [] });
});

test("another type is rejected", () => {
  const pdf = file("application/pdf");
  expect(splitPastedFiles([pdf], config, 0)).toEqual({
    accepted: [],
    rejected: [{ file: pdf, reason: "mime-type" }],
  });
});

test("files past the limit, counting the ones attached, are rejected", () => {
  const [a, b, c] = [file("image/png"), file("image/jpeg"), file("image/png")];
  expect(splitPastedFiles([a, b, c], config, 2)).toEqual({
    accepted: [a, b],
    rejected: [{ file: c, reason: "file-count" }],
  });
});
