import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readSaved, removeSaved, savedIds, writeSaved } from "./storage";

// A plain object is what `Object.keys(localStorage)` sees in a browser
function fakeStorage() {
  const storage = {};
  Object.defineProperties(storage, {
    getItem: { value: (key) => storage[key] ?? null },
    setItem: {
      value: (key, value) => {
        storage[key] = String(value);
      },
    },
    removeItem: {
      value: (key) => {
        delete storage[key];
      },
    },
  });
  return storage;
}

beforeEach(() => vi.stubGlobal("localStorage", fakeStorage()));
afterEach(() => vi.unstubAllGlobals());

test("a saved object is read back and listed", () => {
  writeSaved("vendors", { widths: { name: 200 } });
  expect(readSaved("vendors")).toEqual({ widths: { name: 200 } });
  expect(savedIds()).toEqual(["vendors"]);
});

test("nothing saved reads as null", () => {
  expect(readSaved("vendors")).toBeNull();
});

test("bad JSON and values that aren't objects read as nothing", () => {
  localStorage.setItem("savedLayout:v1:a", "{not json");
  localStorage.setItem("savedLayout:v1:b", "[1]");
  localStorage.setItem("savedLayout:v1:c", "3");
  expect(readSaved("a")).toBeNull();
  expect(readSaved("b")).toBeNull();
  expect(readSaved("c")).toBeNull();
});

test("an empty object removes the entry, and so does removeSaved", () => {
  writeSaved("a", { order: ["x"] });
  writeSaved("b", { order: ["x"] });
  writeSaved("a", {});
  removeSaved("b");
  expect(savedIds()).toEqual([]);
});

test("other keys in storage are not listed", () => {
  localStorage.setItem("gridDensity", "compact");
  expect(savedIds()).toEqual([]);
});

test("blocked storage never throws", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  vi.stubGlobal("localStorage", {
    getItem: blocked,
    setItem: blocked,
    removeItem: blocked,
  });
  expect(readSaved("a")).toBeNull();
  expect(() => writeSaved("a", { order: [] })).not.toThrow();
  expect(() => removeSaved("a")).not.toThrow();
});
