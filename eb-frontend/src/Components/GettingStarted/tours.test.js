import { expect, test } from "vitest";
import { hasTour, tourStops } from "./tours";

const DESKTOP = { menuIsDrawer: false, listView: false, pathname: "/" };
const PHONE = { menuIsDrawer: true, listView: true, pathname: "/" };
const elements = (stops) => stops.map((stop) => stop.element);

test("the accounts tour on a wide screen goes through the menu and Settings' list", () => {
  expect(elements(tourStops("accounts", DESKTOP))).toEqual([
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
    '[role="columnheader"][data-field="startingBalance"]',
    '[data-tour="add-account"]',
  ]);
});

test("on a phone the menu button comes first, and the stops are the cards'", () => {
  expect(elements(tourStops("accounts", PHONE))).toEqual([
    '[data-tour="menu"]',
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
    '[data-tour="card"]',
  ]);
});

test("a narrow page beside a docked menu (the assistant open) gets the cards", () => {
  const stops = tourStops("accounts", { ...DESKTOP, listView: true });
  expect(elements(stops)[0]).toBe('[data-tour="menu-settings"]');
  expect(elements(stops).at(-1)).toBe('[data-tour="card"]');
});

test("already on the page, the stops that get there are left out", () => {
  const stops = tourStops("accounts", { ...PHONE, pathname: "/settings/accounts" });
  expect(elements(stops)[0]).toBe('[data-tour="accounts-table"]');
});

test("on Settings' list, only the section's stop gets there", () => {
  const stops = tourStops("accounts", { ...PHONE, pathname: "/settings" });
  expect(elements(stops).slice(0, 2)).toEqual([
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
  ]);
});

test("links go on, and a stop that opens something is the last", () => {
  for (const screen of [DESKTOP, PHONE]) {
    const stops = tourStops("accounts", screen);
    stops.forEach((stop, index) => {
      if (stop.opens) expect(index).toBe(stops.length - 1);
      expect(stop.popover.title).toBeTruthy();
      expect(stop.popover.description).toBeTruthy();
    });
    expect(stops.filter((stop) => stop.goes)).toHaveLength(screen.menuIsDrawer ? 3 : 2);
  }
});

test("which steps have a tour, and an unknown one is refused", () => {
  expect(hasTour("accounts")).toBe(true);
  expect(hasTour("nope")).toBe(false);
  expect(() => tourStops("nope", DESKTOP)).toThrow('No tour for "nope".');
});
