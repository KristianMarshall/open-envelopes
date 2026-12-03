import { afterEach, expect, test, vi } from "vitest";

// The switch is read from storage when the module loads, so each test loads
// a fresh copy after setting up its storage
async function load(storage) {
  vi.resetModules();
  vi.stubGlobal("localStorage", storage);
  return import("./privacyMode");
}

function fakeStorage(saved = {}) {
  const values = { ...saved };
  return {
    values,
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = String(value);
    },
    removeItem: (key) => {
      delete values[key];
    },
  };
}

afterEach(() => vi.unstubAllGlobals());

test("it is off with nothing saved, and turning it on is saved", async () => {
  const storage = fakeStorage();
  const { isPrivate, setPrivate } = await load(storage);
  expect(isPrivate()).toBe(false);
  setPrivate(true);
  expect(isPrivate()).toBe(true);
  expect(storage.values.privacyMode).toBe("1");
});

test("a saved choice is read back, and turning it off removes it", async () => {
  const storage = fakeStorage({ privacyMode: "1" });
  const { isPrivate, setPrivate } = await load(storage);
  expect(isPrivate()).toBe(true);
  setPrivate(false);
  expect(isPrivate()).toBe(false);
  expect(storage.values).toEqual({});
});

test("storage that throws reads as off, and the switch still works on this page", async () => {
  const fail = () => {
    throw new Error("blocked");
  };
  const { isPrivate, setPrivate } = await load({
    getItem: fail,
    setItem: fail,
    removeItem: fail,
  });
  expect(isPrivate()).toBe(false);
  expect(() => setPrivate(true)).not.toThrow();
  expect(isPrivate()).toBe(true);
});
