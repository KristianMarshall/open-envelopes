// The sample budget's household (docs/code/sample-budget.md): a Canadian
// couple's budget from the first of the month 13 months ago up to `today`,
// as the tables GET returns them. engine.js builds it once per page load.
// It follows eb-backend/scripts/demoData.js (the dev site's data): accounts
// opened with a starting balance in Available to Budget, pay every second
// Friday, bills on fixed days, everyday spending from a seeded random
// generator, events by the calendar, and every payday's Got Paid made by the
// same function the engine answers Got Paid with. This month only the first
// paycheque is given out, whatever the day, so a tour can press Got Paid.

import { DateTime } from "luxon";
import { autoTransfers, categoryBalances } from "./answers";
import { loanStatus } from "../utils/loan";

const PAYCHEQUE = 2480;

// Groups and envelopes: [name, budget, frequency, formula] (frequency: 1
// yearly, 2 monthly); a formula is plain arithmetic equal to the budget, so
// Budget Config finds nothing to update
const GROUPS = {
  Housing: [
    ["Rent", 1650, 2],
    ["Hydro", 115, 2],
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
    ["Groceries", 700, 2, "=175*4"],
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
    ["Christmas", 600, 1, "=50*12"],
    ["Dental", 300, 1, "=150*2"],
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
  parking: ["Green P Parking", "Impark"],
  fixed: ["Maple Property Management", "Hydro One", "Rogers", "Bell", "Square One Insurance", "Intact Insurance", "Netflix", "Spotify", "Toyota Financial", "Kal Tire", "Jiffy Lube", "Air Canada", "Airbnb", "Dentistry on Main", "Best Buy", "LCBO"],
};

// Once a year, on these days ("MM-dd"): [amount, envelope, vendor, memo];
// a negative amount is income into Available to Budget, from the account named
const EVENTS = {
  "01-15": [[79.99, "Hobbies", "Michaels", "New year project"]],
  "02-14": [[128.75, "Dining Out", "The Keg", "Valentine's dinner"]],
  "02-24": [[185, "Dental", "Dentistry on Main", "Checkup and cleaning"]],
  "03-14": [[64.99, "Entertainment", "Ticketmaster", "Raptors tickets"]],
  "04-11": [[54.9, "Car Maintenance", "Kal Tire", "Summer tire swap"]],
  "04-28": [[-1240.36, "Chequing", null, "Tax refund"]],
  "05-23": [[45, "Gifts", "Indigo", "Mom's birthday"]],
  "06-20": [[62.5, "Gifts", "Amazon", "Father's Day"]],
  "06-27": [[-150, "Cash", null, "Sold old bike on Marketplace"]],
  "07-11": [[94.99, "Car Maintenance", "Jiffy Lube", "Oil change"]],
  "07-24": [[210, "Dental", "Shoppers Drug Mart", "Dental cleaning co-pay"]],
  "08-04": [[642.18, "Vacation", "Air Canada", "Flights to Halifax"]],
  "08-10": [[488, "Vacation", "Airbnb", "Halifax, 4 nights"]],
  "08-12": [[74.6, "Vacation", "Local Thai Kitchen", "Dinner in Halifax"]],
  "08-13": [[58.25, "Vacation", "Swiss Chalet", "Lunch on the road"]],
  "09-05": [[135.4, "Clothing", "Old Navy", "Back to school"]],
  "09-19": [[85, "Gifts", "Winners", "Wedding gift"]],
  "10-17": [[641.3, "Car Maintenance", "Kal Tire", "Winter tires"]],
  "10-31": [[34.2, "Household", "Dollarama", "Halloween candy"]],
  "11-14": [[129.99, "Christmas", "Amazon", "Christmas gifts"]],
  "11-28": [[219.99, "Christmas", "Best Buy", "Black Friday gifts"]],
  "12-06": [[142.35, "Christmas", "Amazon", "Christmas gifts"]],
  "12-13": [[96.8, "Christmas", "Indigo", "Christmas gifts"]],
  "12-20": [[74.25, "Christmas", "LCBO", "Holiday party"]],
  "12-23": [[186.42, "Groceries", "Loblaws", "Christmas dinner"]],
  "12-26": [[118.6, "Clothing", "Winners", "Boxing Day"]],
  "12-31": [[92.4, "Dining Out", "The Keg", "New Year's Eve"]],
};
// Extra transfers on those days: [amount, from ("Available" or an envelope), to, memo]
const EXTRAS = {
  "08-04": [340, "Available", "Vacation", "Extra for the trip"],
  "10-17": [400, "Emergency Fund", "Car Maintenance", "Cover winter tires"],
};

// Net worth items: [name, type, value 13 months ago, next month's value]
const NET_WORTH_ITEMS = [
  ["RRSP", "asset", 27400, (value, between) => value + 300 + between(-350, 650)],
  ["Car (2021 Corolla)", "asset", 23100, (value, between) => value - between(180, 260)],
];
// The car's loan (docs/code/loans.md): owed 13 months ago, checked once since
const CAR_LOAN = {
  loanKind: "other",
  loanRate: 4.4,
  loanPayment: 385,
  loanFrequency: 12,
  loanDay: 5,
  owed: 17080,
};

/** A small seeded random generator (mulberry32), the same as demoData.js's */
function seededRandom(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The household's tables, dated up to `today` (yyyy-MM-dd). The same day
 * always gives the same data.
 */
export function buildHousehold(today) {
  const random = seededRandom(20260501);
  const between = (min, max) => Math.round((min + random() * (max - min)) * 100) / 100;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const chance = (p) => random() < p;

  const TODAY = DateTime.fromISO(today);
  const START = TODAY.minus({ months: 13 }).startOf("month");

  const db = {
    timeOptions: [
      { timeOpID: 1, timeOpName: "Yearly", timeOpLength: 1 },
      { timeOpID: 2, timeOpName: "Monthly", timeOpLength: 12 },
      { timeOpID: 3, timeOpName: "Bi-Weekly", timeOpLength: 26 },
      { timeOpID: 4, timeOpName: "Weekly", timeOpLength: 52 },
      { timeOpID: 5, timeOpName: "Daily", timeOpLength: 365 },
      { timeOpID: 6, timeOpName: "Semi-Monthly", timeOpLength: 24 },
    ],
    catGroup: [
      { catGroupID: 1, catGroupName: "Built-in" },
      { catGroupID: 2, catGroupName: "No Group" },
    ],
    category: [],
    account: [],
    vendor: [],
    transaction: [],
    categoryTransfer: [],
    netWorthCategory: [],
    netWorth: [],
    loan: [],
  };
  const envelope = (categoryID, categoryName, catGroupID, categoryBudget, timeOpID, formula = null) =>
    db.category.push({
      categoryID,
      categoryName,
      categoryHidden: 0,
      categoryDeleted: 0,
      categoryBudget,
      categoryBudgetFormula: formula,
      timeOpID,
      categoryDate: null,
      catGroupID,
      payDate: null,
      payBonus: 0,
      payDateAsked: 0,
    });
  // Available to Budget is paid every two weeks
  envelope(1, "Available to Budget", 1, PAYCHEQUE, 3);
  envelope(2, "Account Transfer", 1, null, null);
  const envelopeID = {};
  for (const [group, envelopes] of Object.entries(GROUPS)) {
    const catGroupID = db.catGroup.length + 1;
    db.catGroup.push({ catGroupID, catGroupName: group });
    for (const [name, budget, timeOpID, formula] of envelopes) {
      envelopeID[name] = db.category.length + 1;
      envelope(envelopeID[name], name, catGroupID, budget, timeOpID, formula);
    }
  }
  envelopeID.Available = 1;

  const vendorID = {};
  for (const vendorName of new Set(Object.values(VENDORS).flat())) {
    vendorID[vendorName] = db.vendor.length + 1;
    db.vendor.push({ vendorID: vendorID[vendorName], vendorName, vendorDeleted: 0 });
  }

  const pendingFrom = TODAY.minus({ days: 2 }).toISODate();
  const transaction = (date, amount, categoryID, accountID, vendor, memo) => {
    const transactionID = db.transaction.length + 1;
    const transactionDate = date.toISODate();
    db.transaction.push({
      transactionID,
      transactionDate,
      transactionAmt: amount,
      categoryID,
      accountID,
      vendorID: vendor ? vendorID[vendor] : null,
      transactionMemo: memo,
      transactionPending:
        transactionDate >= pendingFrom && amount < 0 && categoryID !== 2 ? 1 : 0,
    });
    return transactionID;
  };
  const transfer = (row) =>
    db.categoryTransfer.push({ catTranID: db.categoryTransfer.length + 1, ...row });
  const gotPaid = (date) => autoTransfers(db, date.toISODate()).forEach(transfer);
  const extra = (date, amount, from, to, memo) =>
    transfer({
      catTranDate: date.toISODate(),
      catTranAmt: amount,
      fromCategoryID: envelopeID[from],
      toCategoryID: envelopeID[to],
      catTranMemo: memo,
      catTranAutoTran: null,
      catTranExtra: 1,
    });

  const accountID = {};
  for (const [accountName, balance, accountInNetWorth] of [
    ["Chequing", 2350, 1],
    ["Savings", 6800, 1],
    ["Cash", 120, 0],
  ]) {
    accountID[accountName] = db.account.length + 1;
    db.account.push({
      accountID: accountID[accountName],
      accountName,
      accountHidden: 0,
      accountInNetWorth,
      startTransactionID: transaction(START, balance, 1, accountID[accountName], null, "Starting balance"),
      endTransactionID: null,
    });
  }

  const spend = (date, amount, envelopeName, vendor, memo = null, account = "Chequing") =>
    transaction(date, -amount, envelopeID[envelopeName], accountID[account], vendor, memo);
  const income = (date, amount, memo, account = "Chequing") =>
    transaction(date, amount, 1, accountID[account], null, memo);
  const accountTransfer = (date, amount, from, to, memo) => {
    transaction(date, -amount, 2, accountID[from], null, memo);
    transaction(date, amount, 2, accountID[to], null, memo);
  };

  // Every second Friday from the second week
  let payday = START.plus({ days: 7 });
  while (payday.weekday !== 5) payday = payday.plus({ days: 1 });
  db.category[0].payDate = payday.toISODate();
  const isPayday = (day) => day >= payday && Math.round(day.diff(payday, "days").days) % 14 === 0;

  // The opening balances fund the first round of envelopes; most of the
  // savings already there becomes the emergency fund
  gotPaid(START);
  extra(START, 3500, "Available", "Emergency Fund", "Savings already set aside");
  // A month ahead on the bills that come before the second paycheque, as a
  // household that has budgeted for a while is, so they aren't overspent
  // between paycheques
  for (const [name, budget] of [...GROUPS.Housing, ...GROUPS.Transportation.slice(0, 2)])
    extra(START, budget, "Available", name, "A month ahead on bills");

  let paydays = 0;
  for (let day = START; day <= TODAY; day = day.plus({ days: 1 })) {
    const d = day.day;
    const monthName = day.toFormat("LLLL");
    const paidToday = isPayday(day);

    if (paidToday) income(day, PAYCHEQUE, "Paycheque");
    // Fixed bills
    if (d === 1) spend(day, 1650, "Rent", "Maple Property Management", `${monthName} rent`);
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

    const dayOfYear = day.toFormat("MM-dd");
    for (const [amount, where, vendor, memo] of EVENTS[dayOfYear] ?? []) {
      if (amount < 0) income(day, -amount, memo, where);
      else spend(day, amount, where, vendor, memo);
    }
    if (EXTRAS[dayOfYear]) extra(day, ...EXTRAS[dayOfYear]);

    // A little cash from the bank now and then, and savings after the second paycheque
    if (d === 10 && chance(0.6)) accountTransfer(day, 60, "Chequing", "Cash", "ATM withdrawal");
    if (paidToday && ++paydays % 2 === 0) accountTransfer(day, 750, "Chequing", "Savings", "Monthly savings");

    // This month's second paycheque (never before the 15th) waits for the
    // user's own Got Paid: the look around has them choose it
    if (paidToday && !(day.hasSame(TODAY, "month") && day.day > 14)) gotPaid(day);

    // At a finished month's end, cover what was overspent from Available to Budget
    if (day.equals(day.endOf("month").startOf("day")) && day < TODAY) {
      for (const { categoryID, categoryName, Balance } of categoryBalances(db, false))
        if (categoryID > 2 && Balance < 0)
          extra(day, Math.round(-Balance * 100) / 100, "Available", categoryName, "Cover overspending");
    }
  }

  // Net worth: month-end values for the RRSP and the car
  const addNetWorthItem = (netWorthCatName, netWorthCatType) => {
    const netWorthCatID = db.netWorthCategory.length + 1;
    db.netWorthCategory.push({
      netWorthCatID,
      netWorthCatName,
      netWorthCatType,
      netWorthCatHidden: 0,
      netWorthCatDeleted: 0,
    });
    return netWorthCatID;
  };
  const addNetWorthEntry = (netWorthCatID, netWorthDate, value, netWorthMemo) => {
    const entry = {
      netWorthID: db.netWorth.length + 1,
      netWorthDate,
      netWorthAmt: Math.round(value * 100) / 100,
      netWorthMemo,
      netWorthCatID,
    };
    db.netWorth.push(entry);
    return entry;
  };
  for (const [name, type, start, next] of NET_WORTH_ITEMS) {
    const netWorthCatID = addNetWorthItem(name, type);
    let value = start;
    for (let end = START.endOf("month"); end < TODAY; end = end.plus({ months: 1 }).endOf("month")) {
      addNetWorthEntry(netWorthCatID, end.toISODate(), value, null);
      value = next(value, between);
    }
  }

  // The car's loan works its balance out; the lender's was $3.17 less at a check
  const { loanDay, owed, ...terms } = CAR_LOAN;
  const loan = {
    netWorthCatID: addNetWorthItem("Car Loan", "liability"),
    ...terms,
    loanPayday: START.set({ day: loanDay }).toISODate(),
  };
  db.loan.push(loan);
  const first = addNetWorthEntry(
    loan.netWorthCatID,
    START.endOf("month").toISODate(),
    -owed,
    "Checked",
  );
  const checkDate = START.plus({ months: 9 }).endOf("month").toISODate();
  addNetWorthEntry(
    loan.netWorthCatID,
    checkDate,
    3.17 - loanStatus(loan, [first], checkDate).owed,
    "Checked",
  );
  return db;
}
