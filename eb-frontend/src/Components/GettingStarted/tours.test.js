import { expect, test } from "vitest";
import { NEXT_STEPS, STEPS } from "./gettingStartedSteps";
import { hasTour, tourStops } from "./tours";

const DESKTOP = { menuIsDrawer: false, listView: false, pathname: "/" };
const PHONE = { menuIsDrawer: true, listView: true, pathname: "/" };
const elements = (stops) => stops.map((stop) => stop.element);
const titles = (stops) => stops.map((stop) => stop.popover.title);

// Every step with a page, and the stops that get to it on a wide screen
const PAGE_STEPS = {
  accounts: ["menu-settings", "settings-accounts"],
  pay: ["menu-settings", "settings-budget"],
  envelopes: ["menu-settings", "settings-budget"],
  gotPaid: ["menu-envelope-transfer"],
  transactions: ["menu-transactions"],
  theme: ["menu-settings", "settings-display"],
  netWorth: ["menu-net-worth"],
  portfolio: ["menu-settings", "settings-accounts"],
  invite: ["menu-settings", "settings-users"],
  updates: ["menu-settings", "settings-display"],
};
const ALL_SCREENS = [DESKTOP, PHONE, { ...DESKTOP, listView: true }, { ...PHONE, listView: false }];

test("every step of the checklist has a tour, and only those", () => {
  const ids = [...STEPS, ...NEXT_STEPS].map((step) => step.id);
  expect(ids.every(hasTour)).toBe(true);
  expect(ids.sort()).toEqual([...Object.keys(PAGE_STEPS), "install"].sort());
});

test("the accounts tour on a wide screen goes through the menu and Settings' list", () => {
  expect(elements(tourStops("accounts", DESKTOP))).toEqual([
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
    '[role="columnheader"][data-field="startingBalance"]',
    '[data-tour="accounts-table"]',
    '[data-tour="accounts-table"]',
  ]);
});

test("on a phone the menu button comes first, and there's no column to show", () => {
  expect(elements(tourStops("accounts", PHONE))).toEqual([
    '[data-tour="menu"]',
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
    '[data-tour="accounts-table"]',
    '[data-tour="accounts-table"]',
  ]);
});

test("the accounts tour waits for the first account with a balance, then says it's done", () => {
  for (const screen of ALL_SCREENS) {
    const stops = tourStops("accounts", { ...screen, pathname: "/settings/accounts" });
    const waiting = stops.at(-2);
    expect(waiting.popover.title).toBe("Add your first account");
    expect(waiting.waitsFor({ progress: null })).toBe(false);
    expect(waiting.waitsFor({ progress: { hasAccount: true, hasBalance: false } })).toBe(false);
    expect(waiting.waitsFor({ progress: { hasAccount: true, hasBalance: true } })).toBe(true);
    expect(stops.at(-1).popover.title).toBe("All set 🎉");
    expect(stops.filter((stop) => stop.waitsFor)).toHaveLength(1);
  }
});

test("a narrow page beside a docked menu (the assistant open) says to tap Save in the dialog", () => {
  const stops = tourStops("accounts", { ...DESKTOP, listView: true });
  expect(elements(stops)[0]).toBe('[data-tour="menu-settings"]');
  expect(stops.at(-2).popover.description).toContain("tap Save");
  expect(tourStops("accounts", DESKTOP).at(-2).popover.description).toContain("press Enter");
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

test("each page's tour starts with the stops that get there, and on a phone the menu button", () => {
  for (const [stepId, linkStops] of Object.entries(PAGE_STEPS)) {
    expect(elements(tourStops(stepId, DESKTOP)).slice(0, linkStops.length)).toEqual(
      linkStops.map((name) => `[data-tour="${name}"]`),
    );
    expect(elements(tourStops(stepId, PHONE)).slice(0, linkStops.length + 1)).toEqual(
      ['[data-tour="menu"]', ...linkStops.map((name) => `[data-tour="${name}"]`)],
    );
  }
});

test("on its page, a tour leaves out the stops that get there", () => {
  const PAGES = {
    accounts: "/settings/accounts",
    pay: "/settings/budget",
    envelopes: "/settings/budget",
    gotPaid: "/envelope-transfer",
    transactions: "/transactions",
    theme: "/settings/display",
    netWorth: "/networth",
    portfolio: "/settings/accounts",
    invite: "/settings/users",
    updates: "/settings/display",
  };
  for (const [stepId, pathname] of Object.entries(PAGES))
    for (const screen of ALL_SCREENS)
      expect(tourStops(stepId, { ...screen, pathname }).filter((stop) => stop.goes)).toEqual([]);
});

test("the pay tour: pay, frequency, monthly income", () => {
  expect(elements(tourStops("pay", { ...DESKTOP, pathname: "/settings/budget" }))).toEqual([
    '[data-tour="pay"]',
    '[data-tour="frequency"]',
    '[data-tour="monthly-income"]',
  ]);
});

test("the envelopes tour has a Budget header and Add Envelope on a table, a card in list view", () => {
  const on = { pathname: "/settings/budget" };
  expect(elements(tourStops("envelopes", { ...DESKTOP, ...on }))).toEqual([
    '[data-tour="to-allocate"]',
    '[role="columnheader"][data-field="categoryBudgetFormula"]',
    '[data-tour="add-envelope"]',
  ]);
  expect(elements(tourStops("envelopes", { ...PHONE, ...on }))).toEqual([
    '[data-tour="to-allocate"]',
    '[data-tour="card"]',
  ]);
});

test("the Got Paid tour ends on the Got Paid button", () => {
  const stops = tourStops("gotPaid", DESKTOP);
  expect(stops.at(-1).element).toBe('[data-tour="got-paid"]');
  expect(stops.at(-1).opens).toBe(true);
});

test("the transactions tour points at the assistant only when it is on", () => {
  const on = { pathname: "/transactions" };
  expect(elements(tourStops("transactions", { ...DESKTOP, ...on }))).not.toContain('[data-tour="assistant"]');
  expect(elements(tourStops("transactions", { ...DESKTOP, ...on, assistantEnabled: true }))[0]).toBe(
    '[data-tour="assistant"]',
  );
});

test("the theme tour goes to Display and updates and stops on the colours", () => {
  expect(elements(tourStops("theme", { ...DESKTOP, pathname: "/settings/display" }))).toEqual([
    '[data-tour="colours"]',
  ]);
  expect(elements(tourStops("theme", DESKTOP)).at(-1)).toBe('[data-tour="colours"]');
});

test("the net worth tour shows Items, then Add entry", () => {
  expect(titles(tourStops("netWorth", { ...DESKTOP, pathname: "/networth" }))).toEqual(["Items", "Add entry"]);
});

test("the portfolio, invite and updates tours end on their one control", () => {
  expect(elements(tourStops("portfolio", { ...DESKTOP, pathname: "/settings/accounts" }))).toEqual([
    '[data-tour="add-account"]',
  ]);
  expect(elements(tourStops("invite", { ...DESKTOP, pathname: "/settings/users" }))).toEqual([
    '[data-tour="invite"]',
  ]);
  expect(elements(tourStops("updates", { ...DESKTOP, pathname: "/settings/display" }))).toEqual([
    '[data-tour="auto-update"]',
  ]);
});

test("the install tour is one stop at the browser's own UI, and Done installs only with the prompt", () => {
  const desktop = tourStops("install", { ...DESKTOP, canInstall: true });
  expect(desktop).toHaveLength(1);
  expect(desktop[0].element).toBe('[data-tour="browser-top"]');
  expect(desktop[0].installs).toBe(true);
  expect(desktop[0].popover.description).toContain("install icon at the right end of the address bar");

  const phone = tourStops("install", { ...PHONE, canInstall: true });
  expect(phone[0].element).toBe('[data-tour="browser-bottom"]');
  expect(phone[0].installs).toBe(true);

  for (const screen of [DESKTOP, PHONE]) {
    const without = tourStops("install", { ...screen, canInstall: false });
    expect(without[0].element).toBe('[data-tour="browser-menu"]');
    expect(without[0].installs).toBeUndefined();
    expect(without[0].popover.description).toContain("Add to Home screen");
  }
});

test("every stop has a target and text, links go on, and a stop that opens something is the last", () => {
  // A waiting stop's or a choice's buttons replace Next, so it has none of the others' marks
  const marks = ["goes", "opens", "waitsFor", "choices", "installs"];
  for (const stepId of [...STEPS, ...NEXT_STEPS].map((step) => step.id))
    for (const screen of ALL_SCREENS)
      for (const pathname of ["/", "/settings", "/settings/accounts"]) {
        const stops = tourStops(stepId, { ...screen, pathname, canInstall: true, assistantEnabled: true });
        expect(stops.length).toBeGreaterThan(0);
        stops.forEach((stop, index) => {
          if (stop.opens) expect(index).toBe(stops.length - 1);
          expect(marks.filter((mark) => stop[mark]).length).toBeLessThanOrEqual(1);
          expect(stop.element).toMatch(/^(\[data-tour="[a-z-]+"\]|\[role="columnheader"\]\[data-field="\w+"\])$/);
          expect(stop.popover.title).toBeTruthy();
          expect(stop.popover.description).toBeTruthy();
          expect(stop.popover.side).toBeTruthy();
        });
      }
});

test("the accounts tour's links: two on a wide screen, three on a phone", () => {
  for (const screen of [DESKTOP, PHONE])
    expect(tourStops("accounts", screen).filter((stop) => stop.goes)).toHaveLength(screen.menuIsDrawer ? 3 : 2);
});

test("list view's card stop falls back to the page's Add button, and Items can't be tapped", () => {
  const envelopes = tourStops("envelopes", { ...PHONE, pathname: "/settings/budget" }).at(-1);
  expect(envelopes.fallback).toBe('[data-tour="add-envelope"]');
  expect(tourStops("netWorth", { ...DESKTOP, pathname: "/networth" })[0].disableActiveInteraction).toBe(true);
});

test("an unknown step is refused", () => {
  expect(hasTour("nope")).toBe(false);
  expect(() => tourStops("nope", DESKTOP)).toThrow('No tour for "nope".');
});
