import { describe, expect, test } from "vitest";
import { MAX_UPLOAD_BYTES, planShrink } from "./shrinkImage";

describe("planShrink", () => {
  test("recompresses JPEG, PNG and WebP", () => {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      expect(planShrink({ type, size: 5_000_000 })).toEqual({ skip: false });
    }
  });

  test("passes a small GIF through unchanged", () => {
    expect(planShrink({ type: "image/gif", size: 1000 })).toEqual({ skip: true });
  });

  test("refuses a GIF over 2 MB", () => {
    expect(() => planShrink({ type: "image/gif", size: MAX_UPLOAD_BYTES + 1 })).toThrow(
      "larger than 2 MB",
    );
  });

  test("refuses other types", () => {
    expect(() => planShrink({ type: "image/heic", size: 100 })).toThrow(
      "Only JPEG, PNG, WebP and GIF",
    );
    expect(() => planShrink({ type: "", size: 100 })).toThrow("Only JPEG");
  });
});
