import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

// The envelopes tour's choices add and take out the starter set
const added = { groups: [], entries: [{ id: 20 }] };
vi.mock("./starterSets", () => ({
  addStarterEnvelopes: vi.fn(async () => added),
  removeUntouchedStarter: vi.fn(async () => {}),
}));
const { addStarterEnvelopes, removeUntouchedStarter } = await import("./starterSets");
const { NEXT_STEPS, STEPS } = await import("./gettingStartedSteps");
const { backFrom, hasTour, resumeAt, tourParts, tourSample, tourStops } = await import("./tours");

// The page the pay tour's text reads: which `data-tour` marks it has
const onPage = (...marks) =>
  vi.stubGlobal("document", {
    querySelector: (selector) => marks.find((mark) => selector === `[data-tour="${mark}"]`) ?? null,
  });
beforeEach(() => {
  vi.clearAllMocks();
  onPage();
});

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
  expect(ids.sort()).toEqual([...Object.keys(PAGE_STEPS), ...Object.keys(DEMOS), "install", "assistant"].sort());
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

test("the way to a page says what to choose, and where every page is only once per browser", () => {
  const [settings, accounts] = tourStops("accounts", DESKTOP);
  expect(settings.popover.description).toBe("Every page is in the menu on the left. Choose <strong>Settings</strong>.");
  expect(settings.explainsMenu).toBe(true);
  expect(accounts.popover.description).toBe("In Settings, choose <strong>Accounts</strong> to manage your accounts.");
  expect(accounts.explainsMenu).toBeUndefined();
  // On a phone the menu button says it, and the link only names the page
  const [button, link] = tourStops("accounts", PHONE);
  expect(button.popover.description).toBe("Every page is in the menu. Open it.");
  expect(button.explainsMenu).toBe(true);
  expect(link.popover.description).toBe("Choose <strong>Settings</strong>.");
  expect(link.explainsMenu).toBeUndefined();
  // Once said in this browser, just the page
  const explained = tourStops("gotPaid", { ...DESKTOP, menuExplained: true });
  expect(explained[0].popover.description).toBe("Choose <strong>Envelope Transfer</strong>.");
  expect(explained[0].explainsMenu).toBeUndefined();
  expect(tourStops("accounts", { ...PHONE, menuExplained: true })[0].popover.description).toBe("Open the menu.");
  // Each section says what it's there for
  expect(tourStops("pay", DESKTOP)[1].popover.description).toBe("In Settings, choose <strong>Budget Config</strong> to set your pay and envelopes.");
  expect(tourStops("theme", DESKTOP)[1].popover.description).toBe("In Settings, choose <strong>Display and updates</strong> to pick your colours.");
  expect(tourStops("updates", DESKTOP)[1].popover.description).toBe(
    "In Settings, choose <strong>Display and updates</strong> to turn on automatic updates.",
  );
});

test("the tours' words fit any device: no tap or click, and no icon described", () => {
  const screens = ALL_SCREENS.flatMap((screen) => [screen, { ...screen, canInstall: true }]);
  for (const stepId of [...[...STEPS, ...NEXT_STEPS].map((step) => step.id), "around", "netWorthSetUp", "portfolioSetUp"])
    for (const screen of screens)
      for (const stop of tourStops(stepId, { ...screen, assistantEnabled: true, progress: NEW_BUDGET })) {
        const words = `${stop.popover.title} ${text(stop)}`;
        expect(words, `${stepId}: ${stop.popover.title}`).not.toMatch(/\b(tap|taps|tapping|click|clicks|clicking)\b/i);
        expect(words).not.toMatch(/\bthe (gear|two arrows|stacked bars|rising line)\b/);
      }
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

test("a narrow page beside a docked menu (the assistant open) says to choose Save in the dialog", () => {
  const stops = tourStops("accounts", { ...DESKTOP, listView: true });
  expect(elements(stops)[0]).toBe('[data-tour="menu-settings"]');
  expect(stops.at(-2).popover.description).toContain("choose Save");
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

test("the pay tour waits for the pay, then shows how often, the paydays and the monthly income", () => {
  const stops = tourStops("pay", { ...DESKTOP, pathname: BUDGET });
  expect(elements(stops)).toEqual(['[data-tour="pay"]', '[data-tour="frequency"]', '[data-tour="paydays"]', '[data-tour="monthly-income"]']);
  expect(stops[0].waitsFor({ progress: { hasPay: false } })).toBe(false);
  expect(stops[0].waitsFor({ progress: { hasPay: true } })).toBe(true);
  expect(stops.filter((stop) => stop.waitsFor)).toHaveLength(1);
});

test("the pay tour's paydays follow the frequency chosen: an extra paycheque, only a payday, or neither", () => {
  const paydays = tourStops("pay", { ...DESKTOP, pathname: BUDGET })[2];
  // Without the fields (a yearly pay, or none chosen) it points at the frequency
  expect(paydays.fallback).toBe('[data-tour="frequency"]');
  expect(text(paydays)).toContain("Choose it here");
  onPage("paydays");
  expect(text(paydays)).toContain("next payday");
  expect(text(paydays)).not.toContain("extra paycheque");
  onPage("paydays", "extra-paycheque");
  expect(text(paydays)).toContain("<strong>extra paycheque</strong>");
});

test("the pay stops sit to the left of the fields on a wide screen, above them on a phone", () => {
  // So How often, under the pay, stays in view
  const sides = (screen) => tourStops("pay", { ...screen, pathname: BUDGET }).slice(0, 2).map((stop) => stop.popover.side);
  expect(sides(DESKTOP)).toEqual(["left", "left"]);
  expect(sides({ ...DESKTOP, listView: true })).toEqual(["left", "left"]);
  expect(sides(PHONE)).toEqual(["top", "top"]);
});

test("the envelopes tour of a new budget: examples and what came in, To Allocate, a Budget cell, three amounts, your own, To Allocate again, keep or start blank", () => {
  const stops = tourStops("envelopes", { ...DESKTOP, pathname: BUDGET, progress: NEW_BUDGET }).filter(
    (stop) => stop.popover.title !== "Here's what came in",
  );
  const all = tourStops("envelopes", { ...DESKTOP, pathname: BUDGET, progress: NEW_BUDGET });
  // After the examples, the whole table, before To Allocate
  expect(all[1].popover.title).toBe("Here's what came in");
  expect(all[1].element).toBe('[data-tour="budget-table"]');
  expect(text(all[1])).toContain("all at $0");
  expect(titles(stops)).toEqual([
    "Envelopes",
    "To Allocate in Budget",
    "Budget",
    "Give three their amounts",
    "Make one of your own",
    "Watch it move",
    "Keep the examples?",
  ]);
  expect(stops[0].choices.map((choice) => choice.label)).toEqual(["Add examples ✨"]);
  // A real envelope's Budget cell, not a group's heading
  expect(stops[2].element).toContain(".MuiDataGrid-row:not(.tint-heading)");
  expect(stops[2].popover.description).toContain("<code>=INCOME()*0.3</code>");
  expect(stops[3].popover.description).toContain("Groceries");
  expect(stops[4].popover.description).toContain("<code>=PAYCHECK()*0.1</code>");
  expect(stops[4].popover.description).toContain("Frequency");
  // Your own: one more with an amount than when the stop showed
  expect(stops[4].waitsFor({ progress: { budgetedEnvelopes: 3 } })).toBe(false);
  expect(stops[4].waitsFor({ progress: { budgetedEnvelopes: 4 } })).toBe(true);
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
  expect(titles(stops)).toEqual(["To Allocate in Budget", "Budget", "Give three their amounts", "Make one of your own", "Watch it move"]);
  expect(stops.some((stop) => stop.choices)).toBe(false);
});

test("in list view the envelopes tour points at a card and at Add Envelope, whose dialog takes the formula", () => {
  const stops = tourStops("envelopes", { ...PHONE, pathname: BUDGET, progress: NEW_BUDGET });
  expect(elements(stops)).toEqual([
    '[data-tour="budget-table"]',
    '[data-tour="budget-table"]',
    '[data-tour="to-allocate"]',
    '[data-tour="card"]',
    '[data-tour="budget-table"]',
    '[data-tour="add-envelope"]',
    '[data-tour="to-allocate"]',
    '[data-tour="card"]',
  ]);
  expect(stops[3].fallback).toBe('[data-tour="add-envelope"]');
  expect(stops[4].popover.description).toContain("choose Save");
  expect(stops[5].popover.description).toContain("choose Save");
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
  expect(titles(stops)).toEqual(["Envelope Transfer", "Got Paid", "Envelopes filled 🎉", "What's left over"]);
  // The button is only shown: a second Got Paid is the user's choice
  expect(stops[3].disableActiveInteraction).toBe(true);
  expect(text(stops[3], { progress: null, available: "$1,200.00" })).toContain("Available to Budget ($1,200.00) until");
  expect(text(stops[3])).toContain("Available to Budget until");
  const gotPaid = stops[1];
  expect(gotPaid.element).toBe('[data-tour="got-paid"]');
  expect(text(gotPaid, { progress: null, available: "$2,450.00" })).toContain("Available to Budget ($2,450.00 right now) into");
  expect(text(gotPaid)).toContain("Available to Budget into");
  expect(gotPaid.waitsFor({ progress: { hasGotPaid: true } })).toBe(true);
  expect(gotPaid.waitsFor({ progress: { hasGotPaid: false } })).toBe(false);
});

test("the Got Paid stop is done when there is nothing to move, and says why", () => {
  const gotPaid = tourStops("gotPaid", { ...DESKTOP, pathname: "/envelope-transfer", progress: { budgetedEnvelopes: 3 } })[1];
  const progress = { hasGotPaid: false };
  // Not known yet (another page), then something to move, then nothing
  expect(gotPaid.waitsFor({ progress, gotPaidTotal: null })).toBe(false);
  expect(gotPaid.waitsFor({ progress, gotPaidTotal: 850 })).toBe(false);
  expect(gotPaid.waitsFor({ progress, gotPaidTotal: 0 })).toBe(true);
  expect(text(gotPaid, { progress, available: "$1,200.00", gotPaidTotal: 850 })).toContain("Here's the fun part");
  expect(text(gotPaid, { progress, available: "$1,200.00", gotPaidTotal: 0 })).toContain("nothing to move right now");
});

test("while no envelope has an amount, the Got Paid tour offers to give them theirs", async () => {
  for (const screen of ALL_SCREENS) {
    const stops = tourStops("gotPaid", { ...screen, pathname: "/envelope-transfer", progress: { budgetedEnvelopes: 0 } });
    expect(titles(stops)).toEqual(["Envelope Transfer", "Amounts first"]);
    expect(stops.some((stop) => stop.waitsFor)).toBe(false);
    const { tour: later } = await choose(stops[1], "Not now");
    expect(later.end).toHaveBeenCalled();
    const { tour: now } = await choose(stops[1], "Give them amounts");
    expect(now.start).toHaveBeenCalledWith("envelopes");
  }
});

test("the transactions tour waits for the first one; the assistant comes first when it is on", () => {
  const on = { pathname: "/transactions" };
  const stops = tourStops("transactions", { ...DESKTOP, ...on });
  expect(elements(stops)).not.toContain('[data-tour="assistant"]');
  expect(titles(stops)).toEqual(["Transactions", "Add your first transaction", "That's one 🎉"]);
  expect(stops[1].popover.description).toContain("type 54.20 in Amount: it counts as spent");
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

describe("the assistant's tour", () => {
  // The panel says on the page what its chat is doing
  const chat = (state, asksFirst = "true") =>
    vi.stubGlobal("document", { querySelector: () => ({ dataset: { chat: state, asksFirst } }) });
  afterEach(() => vi.unstubAllGlobals());
  const [open, ask, approve, last] = tourStops("assistant", DESKTOP);

  test("opens the chat, sends a request, has the last word, then gives ideas, on whichever page", () => {
    expect(titles([open, ask, approve, last])).toEqual([
      "Meet the assistant ✨",
      "Just ask",
      "You have the last word 👍",
      "Now it's yours 🎉",
    ]);
    expect(open.goes).toBe(true);
    for (const stop of tourStops("assistant", PHONE)) expect(stop.page).toBeNull();
  });

  test("the request's stop waits for the answer, and says so when it failed", () => {
    for (const state of ["ready", "replying"]) {
      chat(state);
      expect(ask.waitsFor({})).toBe(false);
      expect(text(ask)).toContain("typed for you");
      expect(text(ask)).toContain("Nothing changes yet");
    }
    // Without "Ask before changes", sending it makes the move
    chat("ready", "false");
    expect(text(ask)).not.toContain("Nothing changes yet");
    chat("failed");
    expect(ask.waitsFor({})).toBe(false);
    expect(text(ask)).toContain("couldn't answer");
    for (const state of ["asking", "answered"]) {
      chat(state);
      expect(ask.waitsFor({})).toBe(true);
    }
  });

  test("the approval's stop waits for Approve or Deny; with nothing to approve it says when there is", () => {
    chat("asking");
    expect(approve.waitsFor({})).toBe(false);
    expect(text(approve)).toContain("<strong>Deny</strong> leaves everything as it was");
    chat("answered");
    expect(approve.waitsFor({})).toBe(true);
    expect(text(approve)).toContain("Nothing to approve right now");
    expect(approve.fallback).toBe(last.element);
  });
});

test("the updates tour ends on its one control", () => {
  expect(elements(tourStops("updates", { ...DESKTOP, pathname: "/settings/display" }))).toEqual([
    '[data-tour="auto-update"]',
  ]);
});

test("the install tour is one stop at the browser's own UI, and Done installs only with the prompt", () => {
  const desktop = tourStops("install", { ...DESKTOP, canInstall: true });
  expect(desktop).toHaveLength(1);
  // At the bottom centre, out from under Chrome's box at the top
  expect(desktop[0].element).toBe('[data-tour="browser-bottom"]');
  expect(desktop[0].popover.side).toBe("top");
  expect(desktop[0].popover.description).toContain("its box above");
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
  const stops = tourStops("around", DESKTOP);
  expect(elements(stops)).toEqual([
    '[data-tour="sample-banner"]',
    // The page as a whole before one row
    '[data-tour="dashboard-table"]',
    '[data-tour="dashboard-table"] .MuiDataGrid-row:not(.tint-heading):not([data-id="1"])',
    '[data-tour="tour-button"]',
    '[data-tour="menu-transactions"]',
    '[data-tour="transactions-table"]',
    '[data-tour="tour-button"]',
    '[data-tour="menu-envelope-transfer"]',
    '[data-tour="envelope-transfer-table"]',
    '[data-tour="got-paid"]',
    '[data-tour="envelope-transfer-table"]',
    '[data-tour="sample-banner"]',
  ]);
  // The menu is explained once, on the way to Transactions
  expect(stops.filter((stop) => stop.explainsMenu).map((stop) => stop.element)).toEqual(['[data-tour="menu-transactions"]']);
  expect(stops[7].popover.description).toBe("Choose <strong>Envelope Transfer</strong>.");
  // Got Paid waits for the user to choose it
  expect(stops[9].waitsFor).toBeTypeOf("function");
  // On a phone, the menu button before each page
  expect(elements(tourStops("around", PHONE)).filter((element) => element === '[data-tour="menu"]')).toHaveLength(2);
  expect(text(stops.at(-1))).toContain("<strong>Leave</strong> (at the top)");
});

test("the look around's Got Paid waits for the table to gain rows", () => {
  const grid = { getAttribute: () => String(rows) };
  let rows = 10;
  vi.stubGlobal("document", { querySelector: (selector) => (selector.includes("envelope-transfer-table") ? grid : null) });
  try {
    const waiting = tourStops("around", DESKTOP).find((stop) => stop.popover.title === "Payday 💸");
    expect(waiting.waitsFor({})).toBe(false);
    expect(waiting.waitsFor({})).toBe(false);
    // Chosen before the tour got here: nothing is left to move
    expect(waiting.waitsFor({ gotPaidTotal: 0 })).toBe(true);
    rows = 18;
    expect(waiting.waitsFor({})).toBe(true);
  } finally {
    vi.unstubAllGlobals();
  }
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
    "/",
    "/transactions",
    "/transactions",
    "/envelope-transfer",
    "/envelope-transfer",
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

test("after a pause the tour carries on, past a page the user went to by themselves", () => {
  const stops = tourStops("around", PHONE);
  const transfer = tourParts(stops)[2];
  const breather = transfer.start - 1;
  expect(stops[breather].breather).toBe(true);
  // The way there from its first link (the phone's menu button), or none of it
  expect(resumeAt(stops, breather, "/transactions")).toBe(transfer.start);
  expect(resumeAt(stops, breather, "/envelope-transfer")).toBe(transfer.first);
  // Paused on the way itself
  expect(resumeAt(stops, transfer.start + 1, "/transactions")).toBe(transfer.start);
  expect(resumeAt(stops, transfer.start + 1, "/envelope-transfer")).toBe(transfer.first);
  // Any other stop is shown again, wherever the user is
  expect(resumeAt(stops, transfer.first, "/")).toBe(transfer.first);
  // Part of the way: Settings is open, so its section is next
  const accounts = tourStops("accounts", PHONE);
  expect(resumeAt(accounts, 0, "/settings")).toBe(2);
});

test("the look around offers more: Net Worth, Portfolio, Account Reports, and the assistant if you have it", () => {
  const start = vi.fn();
  tourStops("around", DESKTOP)
    .at(-1)
    .choices.at(-1)
    .onChoose({ tour: { start } });
  expect(start).toHaveBeenCalledWith("aroundMore");
  const more = (screen) => tourStops("aroundMore", { ...screen, pathname: "/envelope-transfer" });
  const parts = (stops) => tourParts(stops).map((part) => part.name);
  expect(parts(more(DESKTOP))).toEqual(["Net Worth", "Portfolio", "Account Reports"]);
  expect(parts(more({ ...DESKTOP, ownAssistant: true }))).toEqual(["Net Worth", "Portfolio", "Account Reports", "Assistant"]);
  for (const ownAssistant of [false, true]) {
    const stops = more({ ...PHONE, ownAssistant });
    expect(text(stops.at(-1))).toContain("<strong>Leave</strong> (at the top)");
    // Every page can be left out: a breather before each
    expect(stops.filter((stop) => stop.breather)).toHaveLength(ownAssistant ? 3 : 2);
  }
});

test("in the public demo the look around points at Get it, and always shows the assistant", () => {
  const demo = { ...DESKTOP, demo: true };
  const more = tourStops("aroundMore", { ...demo, pathname: "/envelope-transfer" });
  for (const stops of [tourStops("around", demo), more]) {
    expect(text(stops.at(-1))).toContain("<strong>Get it</strong> (at the top)");
    expect(stops.map(text).join(" ")).not.toContain("Leave");
  }
  expect(tourParts(more).at(-1).name).toBe("Assistant");
  expect(text(more.at(-2))).toContain("It isn't in this demo.");
});

test("in the store app the public demo points at Leave, back to the app's budgets", () => {
  const demo = { ...DESKTOP, demo: true, storeApp: true };
  for (const stops of [tourStops("around", demo), tourStops("aroundMore", { ...demo, pathname: "/envelope-transfer" })]) {
    expect(text(stops.at(-1))).toContain("goes back to your list of budgets");
    expect(text(stops.at(-1))).not.toContain("Get it");
  }
});

test("the assistant's tour stops at its notice only until it was agreed to", () => {
  const titles = (assistantNotice) =>
    tourStops("assistant", { ...DESKTOP, assistantNotice }).map((stop) => stop.popover.title);
  expect(titles(true)).toEqual(titles(false).toSpliced(1, 0, "First, where your words go"));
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
    expect(text(waiting[0])).toContain(screen.listView ? "choose Save" : "press Enter");
  }
});

test("setting up the Portfolio: Investment first, the account, the Portfolio's first activity, then the funding envelope if wanted", async () => {
  const start = { ...DESKTOP, pathname: "/settings/accounts", progress: { budgetAccounts: 2 } };
  const desktop = tourStops("portfolioSetUp", start);
  expect(elements(desktop)).toEqual([
    '[role="columnheader"][data-field="investment"]',
    '[data-tour="accounts-table"]',
    '[data-tour="menu-portfolio"]',
    '[data-tour="portfolio-activity"]',
    '[data-tour="portfolio-figures"]',
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"] [aria-label="Funding envelope"]',
  ]);
  expect(text(desktop[0])).toContain("can't change once it's saved");
  // The account: an investment one, whatever the progress says
  const account = desktop[1];
  expect(account.waitsFor({ progress: { hasPortfolio: true }, hasInvestments: false })).toBe(false);
  expect(account.waitsFor({ progress: { hasPortfolio: false }, hasInvestments: true })).toBe(true);
  // A plain account added meanwhile: say so, and how to take it back
  expect(text(account, { progress: { budgetAccounts: 2 } })).not.toContain("plain account");
  expect(text(account, { progress: { budgetAccounts: 3 } })).toContain("went in as a plain account");
  expect(text(account, { progress: { budgetAccounts: 3 } })).toContain("Undo");
  expect(desktop[2].popover.description).toBe("Your investment account added <strong>Portfolio</strong> to the menu. Choose it to set it up.");
  // The first activity: an investment account with an activity
  expect(desktop[3].waitsFor({ progress: { hasPortfolio: false } })).toBe(false);
  expect(desktop[3].waitsFor({ progress: { hasPortfolio: true } })).toBe(true);
  expect(text(desktop[3])).toContain("a deposit first");
  // Then the choice: done for now ends the tour, Show me goes on to the funding envelope
  const choice = desktop[4];
  expect(choice.choices.map((one) => one.label)).toEqual(["I'm done for now", "Show me"]);
  expect((await choose(choice, "I'm done for now")).tour.end).toHaveBeenCalled();
  expect((await choose(choice, "Show me")).tour.next).toHaveBeenCalled();
  expect(desktop.at(-1).opens).toBe(true);
  expect(new Set(desktop.map((stop) => stop.part))).toEqual(new Set(["Accounts", "Portfolio", "Funding envelope"]));

  // On a phone: no column to show; the dialog's Investment switch
  const phone = tourStops("portfolioSetUp", { ...PHONE, pathname: "/settings/accounts" });
  expect(elements(phone)).toEqual([
    '[data-tour="add-account"]',
    '[data-tour="menu"]',
    '[data-tour="menu-portfolio"]',
    '[data-tour="portfolio-activity"]',
    '[data-tour="portfolio-figures"]',
    '[data-tour="menu"]',
    '[data-tour="menu-settings"]',
    '[data-tour="settings-accounts"]',
    '[data-tour="accounts-table"]',
  ]);
  expect(text(phone[0])).toContain("turn on Investment");
  // Without the count at the start, no warning
  expect(text(phone[0], { progress: { budgetAccounts: 9 } })).not.toContain("plain account");
});

test("an unknown step is refused", () => {
  expect(hasTour("nope")).toBe(false);
  expect(() => tourStops("nope", DESKTOP)).toThrow('No tour for "nope".');
});
