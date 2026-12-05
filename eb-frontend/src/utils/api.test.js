import { afterEach, expect, test, vi } from "vitest";
// api.js reads the page's address when it loads; the unit tests have no page
vi.hoisted(() => {
  globalThis.window ??= { location: { origin: "http://localhost" } };
});
import { fetchWrapper } from "./api";

afterEach(() => vi.restoreAllMocks());

test("a request stopped while its answer arrives is passed on, not logged", async () => {
  const stopped = new DOMException("signal is aborted without reason", "AbortError");
  vi.spyOn(globalThis, "fetch").mockResolvedValue({ ok: true, status: 200, json: () => Promise.reject(stopped) });
  const logged = vi.spyOn(console, "error").mockImplementation(() => {});

  await expect(fetchWrapper({ url: "portfolio/search" })).rejects.toBe(stopped);
  expect(logged).not.toHaveBeenCalled();
});
