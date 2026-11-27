import { expect, test } from "vitest";
import { setupCodeFromHash } from "./setupCodeLink";

test("the setup code comes from #setup= in the address", () => {
  expect(setupCodeFromHash("#setup=K7QM-3XPD-9TWA")).toBe("K7QM-3XPD-9TWA");
});

test("any other hash, or none, gives no code", () => {
  expect(setupCodeFromHash("")).toBe("");
  expect(setupCodeFromHash(undefined)).toBe("");
  expect(setupCodeFromHash("#token")).toBe("");
  expect(setupCodeFromHash("#setup=")).toBe("");
  expect(setupCodeFromHash("#setup=<script>")).toBe("");
});
