import { beforeEach, expect, test, vi } from "vitest";

// The envelopes tour's choices add and take out the starter set
const added = { groups: [], entries: [{ id: 20 }] };
vi.mock("./starterSets", () => ({
  addStarterEnvelopes: vi.fn(async () => added),
  removeUntouchedStarter: vi.fn(async () => {}),
}));
const { addStarterEnvelopes, removeUntouchedStarter } = await import("./starterSets");
const { NEXT_STEPS, STEPS } = await import("./gettingStartedSteps");
const { backFrom, hasTour, tourParts, tourSample, tourStops } = await import("./tours");

beforeEach(() => vi.clearAllMocks());

const DESKTOP = { menuIsDrawer: false, listView: false, pathname: "/" };
const PHONE = { menuIsDrawer: true, listView: true, pathname: "/" };
const elements = (stops) => stops.map((stop) => stop.element);
const titles = (stops) => stops.map((stop) => stop.popover.title);
// A stop's text, also one written when it shows
const text = (stop, context = { progress: null, available: null }) =>
  typeof stop.popover.description === "function" ? stop.popover.description(context) : stop.popover.description;

// Every step with a page, and the stops that get to it on a wide screen
const PAGE_STEPS = {
  accounts: ["menu-settings", "settings-accounts"],
  pay: ["menu-settings", "settings-budget"],
  envelopes: ["menu-settings", "settings-budget"],
  gotPaid: ["menu-envelope-transfer"],
  transactions: ["menu-transactions"],
  theme: ["menu-settings", "settings-display"],
  invite: ["menu-settings", "settings-users"],
  updates: ["menu-settings", "settings-display"],
};
// The demos on the sample budget, and the page each starts on
const DEMOS = { netWorth: "/networth", portfolio: "/portfolio" };
const ALL_SCREENS = [DESKTOP, PHONE, { ...DESKTOP, listView: true }, { ...PHONE, listView: false }];
const NEW_BUDGET = { hasAccount: true, hasBalance: true, hasPay: true, hasEnvelopes: false, hasBudgets: false };
const BUDGET = "/settings/budget";

// A choice's button, run as tour.js runs it
async function choose(stop, label) {
  const tour = { next: vi.fn(), end: vi.fn(), start: vi.fn(), leaveSample: vi.fn() };
  const revalidate = vi.fn();
  await stop.choices.find((choice) => choice.label === label).onChoose({ tour, revalidate });
  return { tour, revalidate };
}

test("every step of the checklist has a tour, and only those", () => {
  const ids = [...STEPS, ...NEXT_STEPS].map((step) => step.id);
  expect(ids.every(hasTour)).toBe(true);
  expect(ids.sort()).toEqual([...Object.keys(PAGE_STEPS), ...Object.keys(DEMOS), "install"].sort());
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

test("the way to a page says what to tap, naming the icon beside a docked menu", () => {
  const [settings, accounts] = tourStops("accounts", DESKTOP);
  expect(settings.popover.description).toBe("Every page is in the menu on the left. Accounts is in Settings, the gear: tap it.");
  expect(accounts.popover.description).toBe("Settings has a list of its own. Tap Accounts, under Budget.");
  expect(tourStops("accounts", PHONE)[1].popover.description).toBe("Every page is in this menu. Accounts is in Settings: tap it.");
  expect(tourStops("gotPaid", DESKTOP)[0].popover.description).toBe(
    "Every page is in the menu on the left. Tap Envelope Transfer, the envelope with an arrow.",
  );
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
    pay: BUDGET,
    envelopes: BUDGET,
    gotPaid: "/envelope-transfer",
    transactions: "/transactions",
    theme: "/settings/display",
    netWorthSetUp: "/networth",
    invite: "/settings/users",
    updates: "/settings/display",
  };
  for (const [stepId, pathname] of Object.entries(PAGES))
    for (const screen of ALL_SCREENS)
      expect(tourStops(stepId, { ...screen, pathname }).filter((stop) => stop.goes)).toEqual([]);
});

test("the pay tour waits for the pay, then shows how often and the monthly income", () => {
  const stops = tourStops("pay", { ...DESKTOP, pathname: BUDGET });
  expect(elements(stops)).toEqual(['[data-tour="pay"]', '[data-tour="frequency"]', '[data-tour="monthly-income"]']);
  expect(stops[0].waitsFor({ progress: { hasPay: false } })).toBe(false);
  expect(stops[0].waitsFor({ progress: { hasPay: true } })).toBe(true);
  expect(stops.filter((stop) => stop.waitsFor)).toHaveLength(1);
});

test("the pay stops sit to the left of the fields on a wide screen, above them on a phone", () => {
  // So How often, under the pay, stays in view
  const sides = (screen) => tourStops("pay", { ...screen, pathname: BUDGET }).slice(0, 2).map((stop) => stop.popover.side);
  expect(sides(DESKTOP)).toEqual(["left", "left"]);
  expect(sides({ ...DESKTOP, listView: true })).toEqual(["left", "left"]);
  expect(sides(PHONE)).toEqual(["top", "top"]);
});

test("the envelopes tour of a new budget: examples, To Allocate, a Budget cell, your own, To Allocate again, keep or start blank", () => {
  const stops = tourStops("envelopes", { ...DESKTOP, pathname: BUDGET, progress: NEW_BUDGET });
  expect(titles(stops)).toEqual([
    "Envelopes",
    "To Allocate in Budget",
    "Budget",
    "Make one of your own",
    "Watch it move",
    "Keep the examples?",
  ]);
  expect(stops[0].choices.map((choice) => choice.label)).toEqual(["Add examples ✨"]);
  // A real envelope's Budget cell, not a group's heading
  expect(stops[2].element).toContain(".MuiDataGrid-row:not(.tint-heading)");
  expect(stops[2].popover.description).toContain("<code>=INCOME()*0.3</code>");
  expect(stops[3].popover.description).toContain("<code>=PAYCHECK()*0.1</code>");
  expect(stops[3].popover.description).toContain("Frequency");
  expect(stops[3].waitsFor({ progress: { hasBudgets: false } })).toBe(false);
  expect(stops[3].waitsFor({ progress: { hasBudgets: true } })).toBe(true);
  expect(stops.at(-1).choices.map((choice) => choice.label)).toEqual(["Start blank", "Keep these examples to fill in"]);
  // To Allocate sits to the left of the docked panel, below its strip on a phone
  expect(stops[1].popover.side).toBe("left");
  expect(tourStops("envelopes", { ...PHONE, pathname: BUDGET, progress: NEW_BUDGET })[1].popover.side).toBe("bottom");
});

test("a budget that has envelopes gets no examples, and no choice at the end", () => {
  const stops = tourStops("envelopes", {
    ...DESKTOP,
    pathname: BUDGET,
    progress: { ...NEW_BUDGET, hasEnvelopes: true },
  });
  expect(titles(stops)).toEqual(["To Allocate in Budget", "Budget", "Make one of your own", "Watch it move"]);
  expect(stops.some((stop) => stop.choices)).toBe(false);
});

test("in list view the envelopes tour points at a card and at Add Envelope, whose dialog takes the formula", () => {
  const stops = tourStops("envelopes", { ...PHONE, pathname: BUDGET, progress: NEW_BUDGET });
  expect(elements(stops)).toEqual([
    '[data-tour="budget-table"]',
    '[data-tour="to-allocate"]',
    '[data-tour="card"]',
    '[data-tour="add-envelope"]',
    '[data-tour="to-allocate"]',
    '[data-tour="card"]',
  ]);
  expect(stops[2].fallback).toBe('[data-tour="add-envelope"]');
  expect(stops[3].popover.description).toContain("tap Save");
});

test("Add examples adds the starter set on the page and moves on; Start blank takes out what it added", async () => {
  const stops = tourStops("envelopes", { ...DESKTOP, pathname: BUDGET, progress: NEW_BUDGET });
  const adding = await choose(stops[0], "Add examples ✨");
  expect(addStarterEnvelopes).toHaveBeenCalledWith({ showRows: true });
  expect(adding.revalidate).toHaveBeenCalled();
  expect(adding.tour.next).toHaveBeenCalled();

  const blank = await choose(stops.at(-1), "Start blank");
  expect(removeUntouchedStarter).toHaveBeenCalledWith(added);
  expect(blank.revalidate).toHaveBeenCalled();
  expect(blank.tour.next).toHaveBeenCalled();
});

test("Keep the examples leaves them, and Start blank without examples added takes out nothing", async () => {
  const stops = tourStops("envelopes", { ...DESKTOP, pathname: BUDGET, progress: NEW_BUDGET });
  const keeping = await choose(stops.at(-1), "Keep these examples to fill in");
  expect(keeping.tour.next).toHaveBeenCalled();
  // (Skipped the examples' stop: nothing was added)
  await choose(stops.at(-1), "Start blank");
  expect(removeUntouchedStarter).not.toHaveBeenCalled();
});

test("the Got Paid tour waits for Got Paid, saying what's in Available to Budget when it's known", () => {
  const stops = tourStops("gotPaid", { ...DESKTOP, pathname: "/envelope-transfer" });
  expect(titles(stops)).toEqual(["Envelope Transfer", "Got Paid", "Envelopes filled 🎉"]);
  const gotPaid = stops[1];
  expect(gotPaid.element).toBe('[data-tour="got-paid"]');
  expect(text(gotPaid, { progress: null, available: "$2,450.00" })).toContain("Available to Budget ($2,450.00 right now) into");
  expect(text(gotPaid)).toContain("Available to Budget into");
  expect(gotPaid.waitsFor({ progress: { hasGotPaid: true } })).toBe(true);
  expect(gotPaid.waitsFor({ progress: { hasGotPaid: false } })).toBe(false);
});

test("the transactions tour waits for the first one; the assistant comes first when it is on", () => {
  const on = { pathname: "/transactions" };
  const stops = tourStops("transactions", { ...DESKTOP, ...on });
  expect(elements(stops)).not.toContain('[data-tour="assistant"]');
  expect(titles(stops)).toEqual(["Transactions", "Add your first transaction", "That's one 🎉"]);
  expect(stops[1].popover.description).toContain("-54.20");
  expect(stops[1].waitsFor({ progress: { hasTransactions: true } })).toBe(true);
  expect(elements(tourStops("transactions", { ...DESKTOP, ...on, assistantEnabled: true }))[0]).toBe(
    '[data-tour="assistant"]',
  );
  // In list view its dialog opens from the + button
  expect(tourStops("transactions", { ...PHONE, ...on })[1].element).toBe('[data-tour="add-transaction"]');
});

test("the theme tour goes to Display and updates and stops on the colours", () => {
  expect(elements(tourStops("theme", { ...DESKTOP, pathname: "/settings/display" }))).toEqual([
    '[data-tour="colours"]',
  ]);
  expect(elements(tourStops("theme", DESKTOP)).at(-1)).toBe('[data-tour="colours"]');
});

test("the invite tour shows what the link opens and says it gives them their own account", () => {
  const stops = tourStops("invite", { ...DESKTOP, pathname: "/settings/users" });
  expect(titles(stops)).toEqual(["Invite someone", "What they'll see 👀"]);
  expect(stops[0].popover.description).toContain("gives them their own account");
  expect(stops.map((stop) => stop.popover.description).join(" ")).not.toMatch(/their own passkey/);
  expect(stops[1].popover.description).toContain('class="app-tour-preview"');
  expect(stops[1].popover.description).toContain("Join the household's budget");
  expect(stops[1].opens).toBe(true);
});

test("the updates tour ends on its one control", () => {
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
      for (const pathname of ["/", "/settings", "/settings/accounts"])
        for (const progress of [null, NEW_BUDGET]) {
          const stops = tourStops(stepId, { ...screen, pathname, canInstall: true, assistantEnabled: true, progress });
          expect(stops.length).toBeGreaterThan(0);
          stops.forEach((stop, index) => {
            if (stop.opens) expect(index).toBe(stops.length - 1);
            expect(marks.filter((mark) => stop[mark]).length).toBeLessThanOrEqual(1);
            expect(stop.element).toMatch(
              /^(\[data-tour="[a-z-]+"\]|\[role="columnheader"\]\[data-field="\w+"\]|\[data-tour="[a-z-]+"\] [^,]+\[data-field="\w+"\])$/,
            );
            expect(stop.popover.title).toBeTruthy();
            expect(text(stop)).toBeTruthy();
            expect(stop.popover.side).toBeTruthy();
          });
        }
});

test("the accounts tour's links: two on a wide screen, three on a phone", () => {
  for (const screen of [DESKTOP, PHONE])
    expect(tourStops("accounts", screen).filter((stop) => stop.goes)).toHaveLength(screen.menuIsDrawer ? 3 : 2);
});

test("the demos run on the sample budget, at their page; no other tour does", () => {
  for (const [stepId, path] of Object.entries({ ...DEMOS, around: "/" })) expect(tourSample(stepId)).toBe(path);
  for (const stepId of [...Object.keys(PAGE_STEPS), "install", "netWorthSetUp", "portfolioSetUp"])
    expect(tourSample(stepId)).toBeNull();
});

test("a demo has no way to its page: it opens there", () => {
  for (const [stepId, pathname] of Object.entries({ ...DEMOS, around: "/" }))
    for (const screen of ALL_SCREENS)
      expect(tourStops(stepId, { ...screen, pathname })[0].goes).toBeUndefined();
});

test("the look around goes from the Dashboard to Transactions and Envelope Transfer, and ends on Leave", () => {
  expect(elements(tourStops("around", DESKTOP))).toEqual([
    '[data-tour="sample-banner"]',
    '[data-tour="dashboard-table"] .MuiDataGrid-row:not(.tint-heading):not([data-id="1"])',
    '[data-tour="tour-button"]',
    '[data-tour="menu-transactions"]',
    '[data-tour="transactions-table"]',
    '[data-tour="tour-button"]',
    '[data-tour="menu-envelope-transfer"]',
    '[data-tour="got-paid"]',
    '[data-tour="sample-banner"]',
  ]);
  // On a phone, the menu button before each page
  expect(elements(tourStops("around", PHONE)).filter((element) => element === '[data-tour="menu"]')).toHaveLength(2);
  expect(text(tourStops("around", DESKTOP).at(-1))).toContain("Leave");
});

test("every stop knows its page: the page's own stops their page, the menu none, Settings' list /settings", () => {
  const stops = tourStops("accounts", PHONE);
  expect(stops.map((stop) => stop.page)).toEqual([
    null,
    null,
    "/settings",
    "/settings/accounts",
    "/settings/accounts",
    "/settings/accounts",
  ]);
  expect(new Set(stops.map((stop) => stop.part))).toEqual(new Set(["Accounts"]));
  const around = tourStops("around", DESKTOP);
  expect(around.filter((stop) => !stop.goes).map((stop) => stop.page)).toEqual([
    "/",
    "/",
    "/",
    "/transactions",
    "/transactions",
    "/envelope-transfer",
    "/envelope-transfer",
  ]);
  for (const stepId of [...STEPS, ...NEXT_STEPS].map((step) => step.id).filter((id) => id !== "install"))
    for (const screen of ALL_SCREENS)
      for (const stop of tourStops(stepId, { ...screen, assistantEnabled: true, progress: NEW_BUDGET })) {
        expect(stop.part).toBeTruthy();
        expect(stop.page === null || stop.page.startsWith("/")).toBe(true);
      }
});

test("a tour's parts are its pages, each with the way there, its own stops and a breather", () => {
  const stops = tourStops("around", PHONE);
  const parts = tourParts(stops);
  expect(parts.map((part) => part.name)).toEqual(["Dashboard", "Transactions", "Envelope Transfer"]);
  // The way to Transactions (the menu button, its link) is Transactions' own
  const transactions = parts[1];
  expect(stops.slice(transactions.start, transactions.first).every((stop) => stop.goes)).toBe(true);
  expect(stops[transactions.first].element).toBe('[data-tour="transactions-table"]');
  expect(stops[transactions.end].breather).toBe(true);
  expect(stops[transactions.end].next).toBe("Envelope Transfer");
  expect(text(stops[transactions.end])).toContain("Next: Envelope Transfer");
  // A one-page tour is one part
  expect(tourParts(tourStops("accounts", DESKTOP)).map((part) => part.name)).toEqual(["Accounts"]);
});

test("a breather ends each page, but not after a stop that waits for the user or offers a choice", () => {
  // The Portfolio's set-up goes from Accounts' waiting stop straight to the way to the Portfolio
  const setUp = tourStops("portfolioSetUp", { ...DESKTOP, pathname: "/settings/accounts" });
  expect(setUp.some((stop) => stop.breather)).toBe(false);
  for (const stepId of ["accounts", "pay", "envelopes", "netWorth", "portfolio"])
    expect(tourStops(stepId, { ...DESKTOP, progress: NEW_BUDGET }).some((stop) => stop.breather)).toBe(false);
});

test("Back goes to the stop before, past the way to a page and its breather, to the page before", () => {
  const stops = tourStops("around", PHONE);
  const [dashboard, transactions] = tourParts(stops);
  expect(backFrom(stops, transactions.first)).toBe(dashboard.last);
  // On the way, a link goes back to the stop before it
  expect(backFrom(stops, transactions.first - 1)).toBe(transactions.first - 2);
  expect(backFrom(stops, 0)).toBeNull();
  // Only links before a page's first stop: nowhere to go back to
  const accounts = tourStops("accounts", DESKTOP);
  expect(backFrom(accounts, 2)).toBeNull();
  expect(backFrom(accounts, 3)).toBe(2);
});

test("the Net Worth demo ends on a choice: set up mine, or maybe later", async () => {
  const stops = tourStops("netWorth", { ...DESKTOP, pathname: "/networth" });
  expect(titles(stops)).toEqual(["Net worth", "Month by month", "Entries", "Track yours?"]);
  const last = stops.at(-1);
  expect(last.disableActiveInteraction).toBe(true);
  expect(last.choices.map((choice) => choice.label)).toEqual(["Maybe later", "Show me how to add mine"]);
  expect((await choose(last, "Show me how to add mine")).tour.leaveSample).toHaveBeenCalledWith("/networth", "netWorthSetUp");
  expect((await choose(last, "Maybe later")).tour.leaveSample).toHaveBeenCalledWith("/");
});

test("the Portfolio demo ends on the same choice, setting up in Settings > Accounts", async () => {
  const stops = tourStops("portfolio", { ...DESKTOP, pathname: "/portfolio" });
  expect(elements(stops)).toEqual([
    '[data-tour="portfolio-figures"]',
    '[data-tour="portfolio-chart"]',
    '[data-tour="portfolio-details"]',
    '[data-tour="portfolio-activity"]',
  ]);
  const last = stops.at(-1);
  expect(last.choices.map((choice) => choice.label)).toEqual(["Maybe later", "Show me how to add mine"]);
  expect((await choose(last, "Show me how to add mine")).tour.leaveSample).toHaveBeenCalledWith(
    "/settings/accounts",
    "portfolioSetUp",
  );
  expect((await choose(last, "Maybe later")).tour.leaveSample).toHaveBeenCalledWith("/");
});

test("setting up Net Worth: items explained (not tappable), then it waits for the first entry", () => {
  for (const screen of ALL_SCREENS) {
    const stops = tourStops("netWorthSetUp", { ...screen, pathname: "/networth" });
    expect(stops[0].element).toBe('[data-tour="net-worth-items"]');
    expect(stops[0].disableActiveInteraction).toBe(true);
    const waiting = stops.filter((stop) => stop.waitsFor);
    expect(waiting).toHaveLength(1);
    expect(waiting[0].waitsFor({ progress: { hasNetWorth: false } })).toBe(false);
    expect(waiting[0].waitsFor({ progress: { hasNetWorth: true } })).toBe(true);
    expect(waiting[0].element).toBe(screen.listView ? '[data-tour="net-worth-add"]' : '[data-tour="net-worth-table"]');
    expect(text(waiting[0])).toContain(screen.listView ? "tap Save" : "press Enter");
  }
});

test("setting up the Portfolio waits for the investment account, then goes to the Portfolio", () => {
  const desktop = tourStops("portfolioSetUp", { ...DESKTOP, pathname: "/settings/accounts" });
  expect(elements(desktop)).toEqual([
    '[data-tour="accounts-table"]',
    '[data-tour="menu-portfolio"]',
    '[data-tour="portfolio-activity"]',
  ]);
  expect(desktop[0].waitsFor({ progress: { hasPortfolio: false } })).toBe(false);
  expect(desktop[0].waitsFor({ progress: { hasPortfolio: true } })).toBe(true);
  expect(desktop[1].popover.description).toBe("Every page is in the menu on the left. Tap Portfolio, the rising line.");
  expect(elements(tourStops("portfolioSetUp", { ...PHONE, pathname: "/settings/accounts" }))).toEqual([
    '[data-tour="add-account"]',
    '[data-tour="menu"]',
    '[data-tour="menu-portfolio"]',
    '[data-tour="portfolio-activity"]',
  ]);
});

test("an unknown step is refused", () => {
  expect(hasTour("nope")).toBe(false);
  expect(() => tourStops("nope", DESKTOP)).toThrow('No tour for "nope".');
});
