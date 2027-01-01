// Fills an empty database with just over a year of realistic budget data,
// up to today, for the dev site. Run it against a database that has no
// transactions yet (it refuses otherwise); the backend creates the schema on
// the first connect if the database doesn't exist:
//
//   MYSQL_DATABASE=BudgetDevFresh node scripts/demoData.js
//
// Accounts are made with createAccount (opening balances in Available to
// Budget) and every payday runs the real Got Paid (autoCatTransferInsert), so
// the envelope transfers are what the app itself would make. The random
// choices use a fixed seed, so a run on the same day gives the same data.
// No user is created: register on the site afterwards.
require("dotenv").config({ quiet: true });
const { DateTime } = require("luxon");
const db = require("../db/db");
const { querySql } = db;
const { createAccount } = require("../db/queries/Account.queries");
const { createLoan } = require("../db/queries/Loan.queries");
const { autoCatTransferInsert } = require("../db/queries/CategoryTransfer.queries");

const START = DateTime.fromISO("2025-10-01");
const TODAY = DateTime.now().startOf("day");
const FIRST_PAYDAY = DateTime.fromISO("2025-10-10"); // every second Friday
const PAYCHEQUE = 2480.0;

// Small seeded random generator (mulberry32)
let seed = 20260501;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const between = (min, max) => Math.round((min + random() * (max - min)) * 100) / 100;
const pick = (list) => list[Math.floor(random() * list.length)];
const chance = (p) => random() < p;

// Groups and envelopes: [name, budget, frequency] (frequency: 1 yearly, 2 monthly)
const GROUPS = {
  Housing: [
    ["Rent", 1650, 2],
    ["Hydro", 95, 2],
    ["Internet", 85, 2],
    ["Phone", 65, 2],
    ["Tenant Insurance", 28, 2],
  ],
  Transportation: [
    ["Car Payment", 385, 2],
    ["Car Insurance", 160, 2],
    ["Gas", 180, 2],
    ["Car Maintenance", 50, 2],
    ["Parking", 30, 2],
  ],
  Everyday: [
    ["Groceries", 700, 2],
    ["Dining Out", 225, 2],
    ["Household", 60, 2],
    ["Personal Care", 50, 2],
    ["Clothing", 75, 2],
    ["Pharmacy", 25, 2],
  ],
  Fun: [
    ["Entertainment", 60, 2],
    ["Subscriptions", 35, 2],
    ["Gifts", 50, 2],
    ["Hobbies", 40, 2],
  ],
  "Savings Goals": [
    ["Emergency Fund", 500, 2],
    ["Vacation", 250, 2],
    ["Car Replacement", 250, 2],
    ["Christmas", 600, 1],
    ["Dental", 300, 1],
  ],
};

const VENDORS = {
  groceries: ["Loblaws", "No Frills", "Costco", "Farm Boy", "Metro"],
  dining: ["Tim Hortons", "Starbucks", "The Keg", "Pizza Pizza", "Swiss Chalet", "Local Thai Kitchen", "Sushi Bay", "A&W"],
  gas: ["Petro-Canada", "Esso", "Shell", "Costco Gas"],
  household: ["Canadian Tire", "Dollarama", "Walmart", "Home Depot", "Amazon"],
  personal: ["Shoppers Drug Mart", "Great Clips"],
  clothing: ["Winners", "Mark's", "Old Navy", "Sport Chek"],
  entertainment: ["Cineplex", "Steam", "Indigo", "Ticketmaster"],
  hobbies: ["Michaels", "Amazon", "Sport Chek"],
  gifts: ["Amazon", "Indigo", "Winners"],
  parking: ["Green P Parking", "Impark"],
  fixed: ["Maple Property Management", "Hydro One", "Rogers", "Bell", "Square One Insurance", "Intact Insurance", "Netflix", "Spotify", "Toyota Financial", "Kal Tire", "Jiffy Lube", "Air Canada", "Airbnb", "Shoppers Drug Mart", "Canada Revenue Agency", "Dentistry on Main", "Best Buy", "LCBO"],
};

async function main() {
  await db.connectDatabase();
  const [{ count }] = await querySql("SELECT COUNT(*) AS count FROM transaction;");
  if (count > 0) throw new Error(`${process.env.MYSQL_DATABASE} already has ${count} transactions; use an empty database.`);

  // Available to Budget is paid every two weeks
  await querySql(
    "UPDATE category SET timeOpID = 3, categoryBudget = ?, payDate = ?, payBonus = 0 WHERE categoryID = 1;",
    [PAYCHEQUE, FIRST_PAYDAY.toISODate()],
  );

  const envelope = {};
  for (const [group, envelopes] of Object.entries(GROUPS)) {
    const { insertId: catGroupID } = await querySql("INSERT INTO catGroup (catGroupName) VALUES (?);", [group]);
    for (const [name, budget, timeOpID] of envelopes) {
      const { insertId } = await querySql(
        "INSERT INTO category (categoryName, categoryBudget, timeOpID, catGroupID) VALUES (?, ?, ?, ?);",
        [name, budget, timeOpID, catGroupID],
      );
      envelope[name] = insertId;
    }
  }

  const vendor = {};
  for (const name of new Set(Object.values(VENDORS).flat())) {
    vendor[name] = (await querySql("INSERT INTO vendor (vendorName) VALUES (?);", [name])).insertId;
  }

  const account = {};
  for (const [name, balance, inNetWorth] of [["Chequing", 2350, 1], ["Savings", 6800, 1], ["Cash", 120, 0]]) {
    const result = await createAccount({ accountName: name, startingBalance: balance, accountInNetWorth: inNetWorth, startingDate: START.toISODate() }, "demoData");
    account[name] = result.insertId;
  }

  // Everything for one day, then Got Paid if it's a payday
  const rows = [];
  const spend = (date, amount, envelopeName, vendorName, memo = null, accountName = "Chequing") =>
    rows.push([date.toISODate(), -amount, envelope[envelopeName], account[accountName], vendorName ? vendor[vendorName] : null, memo]);
  const income = (date, amount, memo, accountName = "Chequing") =>
    rows.push([date.toISODate(), amount, 1, account[accountName], null, memo]);
  const accountTransfer = (date, amount, from, to, memo) => {
    rows.push([date.toISODate(), -amount, 2, account[from], null, memo]);
    rows.push([date.toISODate(), amount, 2, account[to], null, memo]);
  };
  // A move between envelopes that Got Paid doesn't count (catTranExtra)
  const extra = (date, amount, from, to, memo) =>
    querySql(
      "INSERT INTO categoryTransfer (catTranDate, catTranAmt, fromCategoryID, toCategoryID, catTranMemo, catTranExtra) VALUES (?, ?, ?, ?, ?, 1);",
      [date.toISODate(), amount, from === "Available" ? 1 : envelope[from], envelope[to], memo],
    );
  const balances = () =>
    querySql(
      `SELECT c.categoryID AS id, c.categoryName AS name,
         COALESCE((SELECT SUM(transactionAmt) FROM transaction t WHERE t.categoryID = c.categoryID), 0)
         + COALESCE((SELECT SUM(catTranAmt) FROM categoryTransfer WHERE toCategoryID = c.categoryID), 0)
         - COALESCE((SELECT SUM(catTranAmt) FROM categoryTransfer WHERE fromCategoryID = c.categoryID), 0) AS balance
       FROM category c WHERE c.categoryID > 2;`,
    );

  const flush = async () => {
    if (rows.length === 0) return;
    const pendingFrom = TODAY.minus({ days: 2 }).toISODate();
    await querySql(
      `INSERT INTO transaction (transactionDate, transactionAmt, categoryID, accountID, vendorID, transactionMemo, transactionPending) VALUES ?;`,
      [rows.map((row) => [...row, row[0] >= pendingFrom && row[1] < 0 && row[2] !== 2 ? 1 : 0])],
    );
    rows.length = 0;
  };

  let paydays = 0;
  // The opening balances fund the first round of envelopes; most of the
  // savings already there becomes the emergency fund
  await autoCatTransferInsert(START.toISODate(), "demoData");
  await extra(START, 6000, "Available", "Emergency Fund", "Savings already set aside");

  for (let day = START; day <= TODAY; day = day.plus({ days: 1 })) {
    const d = day.day;
    const month = day.toFormat("LLLL");
    const isPayday = Math.round(day.diff(FIRST_PAYDAY, "days").days) % 14 === 0 && day >= FIRST_PAYDAY;

    if (isPayday) income(day, PAYCHEQUE, "Paycheque");
    // Fixed bills
    if (d === 1) spend(day, 1650, "Rent", "Maple Property Management", `${month} rent`);
    if (d === 3) spend(day, 28, "Tenant Insurance", "Square One Insurance");
    if (d === 5) spend(day, 385, "Car Payment", "Toyota Financial");
    if (d === 8) spend(day, [12, 1, 2, 3].includes(day.month) ? between(112, 158) : between(68, 105), "Hydro", "Hydro One");
    if (d === 12) spend(day, 85, "Internet", "Rogers");
    if (d === 15) spend(day, 160, "Car Insurance", "Intact Insurance");
    if (d === 18) spend(day, 65, "Phone", "Bell");
    if (d === 20) spend(day, 20.99, "Subscriptions", "Netflix");
    if (d === 22) spend(day, 11.99, "Subscriptions", "Spotify");

    // Groceries: a big shop on Saturdays, top-ups midweek
    if (day.weekday === 6) spend(day, between(80, 150), "Groceries", pick(VENDORS.groceries), chance(0.2) ? "Weekly shop" : null);
    if (day.weekday === 3 && chance(0.5)) spend(day, between(12, 38), "Groceries", pick(["Metro", "No Frills"]), null, chance(0.15) ? "Cash" : "Chequing");
    if (d === 2 && chance(0.6)) spend(day, between(150, 230), "Groceries", "Costco", "Costco run");

    // Gas about every eight days
    if (d % 8 === 0) spend(day, between(48, 72), "Gas", pick(VENDORS.gas));

    // Dining: coffee most weekdays some weeks, a meal out on weekends
    if (day.weekday <= 5 && chance(0.25)) spend(day, between(2.5, 7.5), "Dining Out", pick(["Tim Hortons", "Starbucks"]), null, chance(0.3) ? "Cash" : "Chequing");
    if (day.weekday >= 5 && chance(0.25)) spend(day, between(22, 85), "Dining Out", pick(VENDORS.dining));

    if (chance(0.06)) spend(day, between(8, 55), "Household", pick(VENDORS.household));
    if (chance(0.04)) spend(day, between(9, 40), "Personal Care", pick(VENDORS.personal));
    if (chance(0.025)) spend(day, between(25, 90), "Clothing", pick(VENDORS.clothing));
    if (chance(0.04)) spend(day, between(10, 35), "Entertainment", pick(VENDORS.entertainment));
    if (chance(0.03)) spend(day, between(12, 45), "Hobbies", pick(VENDORS.hobbies));
    if (day.weekday <= 5 && chance(0.05)) spend(day, between(4, 18), "Parking", pick(VENDORS.parking));
    if (d === 14 && chance(0.5)) spend(day, between(12, 30), "Pharmacy", "Shoppers Drug Mart", "Prescription");

    // Events
    const iso = day.toISODate();
    if (iso === "2025-10-31") spend(day, 34.2, "Household", "Dollarama", "Halloween candy");
    if (iso === "2025-11-08") spend(day, 89.5, "Car Maintenance", "Kal Tire", "Winter tire swap");
    if (iso === "2025-11-29") spend(day, 219.99, "Christmas", "Best Buy", "Black Friday gifts");
    if (iso === "2025-12-06") spend(day, 142.35, "Christmas", "Amazon", "Christmas gifts");
    if (iso === "2025-12-13") spend(day, 96.8, "Christmas", "Indigo", "Christmas gifts");
    if (iso === "2025-12-20") spend(day, 74.25, "Christmas", "LCBO", "Holiday party");
    if (iso === "2025-12-23") spend(day, 186.42, "Groceries", "Loblaws", "Christmas dinner");
    if (iso === "2025-12-26") spend(day, 118.6, "Clothing", "Winners", "Boxing Day");
    if (iso === "2025-12-31") spend(day, 92.4, "Dining Out", "The Keg", "New Year's Eve");
    if (iso === "2026-01-15") spend(day, 79.99, "Hobbies", "Michaels", "New year project");
    if (iso === "2026-02-14") spend(day, 128.75, "Dining Out", "The Keg", "Valentine's dinner");
    if (iso === "2026-02-24") spend(day, 185, "Dental", "Dentistry on Main", "Checkup and cleaning");
    if (iso === "2026-03-14") spend(day, 64.99, "Entertainment", "Ticketmaster", "Raptors tickets");
    if (iso === "2026-04-11") spend(day, 54.9, "Car Maintenance", "Kal Tire", "Summer tire swap");
    if (iso === "2026-04-28") income(day, 1240.36, "Tax refund");
    if (iso === "2026-05-23") spend(day, 45, "Gifts", "Indigo", "Mom's birthday");
    if (iso === "2026-06-20") spend(day, 62.5, "Gifts", "Amazon", "Father's Day");
    if (iso === "2026-07-11") spend(day, 94.99, "Car Maintenance", "Jiffy Lube", "Oil change");
    if (iso === "2026-07-24") spend(day, 210, "Dental", "Shoppers Drug Mart", "Dental cleaning co-pay");
    if (iso === "2026-08-04") spend(day, 642.18, "Vacation", "Air Canada", "Flights to Halifax");
    if (iso === "2026-08-10") spend(day, 488.0, "Vacation", "Airbnb", "Halifax, 4 nights");
    if (iso === "2026-08-12") spend(day, 74.6, "Vacation", "Local Thai Kitchen", "Dinner in Halifax");
    if (iso === "2026-08-13") spend(day, 58.25, "Vacation", "Swiss Chalet", "Lunch on the road");
    if (iso === "2026-08-04") await extra(day, 340, "Available", "Vacation", "Extra for the trip");
    if (iso === "2026-09-05") spend(day, 135.4, "Clothing", "Old Navy", "Back to school");
    if (iso === "2026-09-19") spend(day, 85, "Gifts", "Winners", "Wedding gift");
    if (iso === "2026-10-17") spend(day, 641.3, "Car Maintenance", "Kal Tire", "Winter tires");
    if (iso === "2026-10-17") await extra(day, 400, "Emergency Fund", "Car Maintenance", "Cover winter tires");
    if (iso === "2026-10-31") spend(day, 38.5, "Household", "Dollarama", "Halloween candy");
    if (iso === "2026-11-07") spend(day, 129.99, "Christmas", "Amazon", "Christmas gifts");
    if (iso === "2026-11-14") spend(day, 86.4, "Christmas", "Indigo", "Christmas gifts");
    if (iso === "2026-06-27") income(day, 150, "Sold old bike on Marketplace", "Cash");

    // A little cash from the bank now and then, and savings after the second paycheque
    if (d === 10 && chance(0.6)) accountTransfer(day, 60, "Chequing", "Cash", "ATM withdrawal");
    if (isPayday && ++paydays % 2 === 0) accountTransfer(day, 750, "Chequing", "Savings", "Monthly savings");

    await flush();
    if (isPayday) await autoCatTransferInsert(iso, "demoData");

    // At a finished month's end, cover what was overspent from Available to Budget
    if (day.equals(day.endOf("month").startOf("day")) && day < TODAY) {
      for (const { name, balance } of await balances()) {
        if (balance < 0) await extra(day, Math.round(-balance * 100) / 100, "Available", name, "Cover overspending");
      }
    }
  }

  // Net worth: month-end values for investments and the car, and the car's
  // loan, which works its balance out
  const items = [
    ["TFSA", "asset", 15200, (v) => v + 250 + between(-180, 420)],
    ["RRSP", "asset", 27400, (v) => v + 300 + between(-350, 650)],
    ["Car (2021 Corolla)", "asset", 23100, (v) => v - between(180, 260)],
  ];
  await createLoan(
    {
      netWorthCatName: "Car Loan",
      loanKind: "other",
      loanRate: 4.4,
      loanPayment: 385,
      loanFrequency: 12,
      loanPayday: START.set({ day: 5 }).toISODate(),
      owed: 17080,
      date: START.endOf("month").toISODate(),
    },
    "demoData",
  );
  for (const [name, type, start, next] of items) {
    const { insertId } = await querySql("INSERT INTO netWorthCategory (netWorthCatName, netWorthCatType) VALUES (?, ?);", [name, type]);
    let value = start;
    for (let month = START.endOf("month"); month < TODAY; month = month.plus({ months: 1 }).endOf("month")) {
      await querySql("INSERT INTO netWorth (netWorthDate, netWorthAmt, netWorthCatID) VALUES (?, ?, ?);", [month.toISODate(), Math.round(value * 100) / 100, insertId]);
      value = next(value);
    }
  }

  const [summary] = await querySql(
    `SELECT (SELECT COUNT(*) FROM transaction) AS transactions, (SELECT COUNT(*) FROM categoryTransfer) AS transfers,
       (SELECT COUNT(*) FROM category) AS envelopes, (SELECT COUNT(*) FROM vendor) AS vendors, (SELECT COUNT(*) FROM netWorth) AS netWorth;`,
  );
  console.log(`Filled ${process.env.MYSQL_DATABASE}:`, summary);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
