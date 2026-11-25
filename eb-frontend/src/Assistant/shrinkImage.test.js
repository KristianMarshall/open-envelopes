import { describe, expect, test } from "vitest";
import { MAX_SLICES, MAX_UPLOAD_BYTES, planShrink, planSlices } from "./shrinkImage";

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

describe("planSlices", () => {
  test("an image that fits is one slice, unscaled", () => {
    const plan = planSlices({ width: 1080, height: 2400 });
    expect(plan.scale).toBe(1);
    expect(plan.slices).toEqual([{ x: 0, y: 0, width: 1080, height: 2400 }]);
  });

  test("one that is a little too long is scaled, not cut", () => {
    const { scale, slices } = planSlices({ width: 1080, height: 3000 });
    expect(slices).toHaveLength(1);
    expect(slices[0].height).toBe(2576);
    expect(scale).toBeCloseTo(2576 / 3000);
  });

  test("a long phone screenshot is cut top to bottom with 200px overlap", () => {
    const { scale, direction, slices } = planSlices({ width: 1080, height: 12500 });
    expect(scale).toBe(1);
    expect(direction).toBe("down");
    expect(slices).toHaveLength(6);
    expect(slices.every((slice) => slice.width === 1080 && slice.height === 2576)).toBe(true);
    expect(slices[1].y).toBe(2576 - 200);
    expect(slices[5].y + slices[5].height).toBe(12500);
  });

  test("a wide image is cut left to right", () => {
    const { direction, slices } = planSlices({ width: 6000, height: 1000 });
    expect(direction).toBe("across");
    expect(slices).toHaveLength(3);
    expect(slices[0]).toEqual({ x: 0, y: 0, width: 2576, height: 1000 });
    expect(slices[1].x).toBe(2376);
    expect(slices[2].x + slices[2].width).toBe(6000);
  });

  test("a wide desktop page is scaled to 1568 wide, then cut within 3.6 megapixels", () => {
    const { scale, slices } = planSlices({ width: 2560, height: 8000 });
    expect(scale).toBeCloseTo(1568 / 2560);
    expect(slices).toHaveLength(3);
    for (const slice of slices) {
      expect(slice.width).toBe(1568);
      expect(slice.width * slice.height).toBeLessThanOrEqual(4784 * 750);
    }
    expect(slices[2].y + slices[2].height).toBe(4900);
  });

  test("a 12 MP photo is one image", () => {
    const { scale, slices } = planSlices({ width: 4000, height: 3000 });
    expect(scale).toBeCloseTo(1568 / 3000);
    expect(slices).toHaveLength(1);
  });

  test("a very long image makes more than the limit", () => {
    expect(planSlices({ width: 1080, height: 40000 }).slices.length).toBeGreaterThan(MAX_SLICES);
  });
});
