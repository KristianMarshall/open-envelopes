// Records the sample budget's Portfolio (eb-frontend/src/SampleBudget/,
// docs/code/sample-budget.md): builds a TFSA with two CAD ETFs (monthly
// deposits and buys, quarterly dividends, a close for every weekday) in an
// empty database, asks the backend's own Portfolio queries for what the page
// and the Accounts panel show today, and writes it to
// eb-frontend/src/SampleBudget/portfolio.json with the date it was recorded
// on. The sample shifts its dates to the day it is shown.
//
// Run it against a throwaway database, never the dev one: it refuses a
// database that has any portfolio account. It reads no .env, so every MySQL
// setting comes from the command line:
//
//   docker run -d --rm --name eb-sample-portfolio -p 13399:3306 --tmpfs /var/lib/mysql \
//     -e MYSQL_ROOT_PASSWORD=sample mariadb:12.0.2
//   MYSQL_HOST=127.0.0.1 MYSQL_PORT=13399 MYSQL_USER=root MYSQL_PASSWORD=sample \
//     MYSQL_DATABASE=sample node scripts/samplePortfolio.js
//   docker rm -f eb-sample-portfolio
//
// Run it again after changing what GET /api/portfolio, /portfolio/holding-history,
// /portfolio/balances or /portfolio/accounts answer (the "sample Portfolio's
// recording" test in tests/specs/sample-budget.spec.js fails until then).
const fs = require("fs");
const path = require("path");
const { DateTime } = require("luxon");
const db = require("../db/db");
const { querySql } = db;
const portfolio = require("../db/queries/Portfolio.queries");

const OUTPUT = path.join(__dirname, "../../eb-frontend/src/SampleBudget/portfolio.json");
const isWeekday = (day) => day.weekday <= 5;
const nextWeekday = (day) => (isWeekday(day) ? day : nextWeekday(day.plus({ days: 1 })));
const lastWeekday = (day) => (isWeekday(day) ? day : lastWeekday(day.minus({ days: 1 })));
// A market day, so the page shows a change since the day before
const TODAY = lastWeekday(DateTime.now().startOf("day"));
const START = TODAY.minus({ months: 24 }).startOf("month");
const DEPOSIT = 500; // on the 3rd of each month; the cash is split between the ETFs
// [symbol, name, first close, yearly growth, swing, dividend a share each quarter]
const SECURITIES = [
  ["XEQT", "iShares Core Equity ETF Portfolio", 26.4, 0.11, 0.9, 0.1],
  ["VFV", "Vanguard S&P 500 Index ETF", 98.5, 0.16, 3.2, 0.3],
];

const round = (value, places) => Math.round(value * 10 ** places) / 10 ** places;

/** A smooth made-up close: a steady climb with two slow waves on it. */
function closeOn([, , first, growth, swing], day) {
  const days = day.diff(START, "days").days;
  return round(first * (1 + growth) ** (days / 365) + swing * Math.sin(days / 23) + (swing / 2) * Math.sin(days / 71), 4);
}

async function main() {
  await db.connectDatabase();
  const [{ count }] = await querySql("SELECT COUNT(*) AS count FROM portfolioAccount;");
  if (count > 0) throw new Error(`${process.env.MYSQL_DATABASE} already has a portfolio; use a throwaway database.`);

  const { insertId: accountID } = await querySql(
    "INSERT INTO portfolioAccount (portfolioAccountName) VALUES ('TFSA');",
  );
  const securityIDs = [];
  for (const [symbol, name] of SECURITIES) {
    const { insertId } = await querySql(
      `INSERT INTO security (securitySymbol, securityName, securityCurrency, securityType, securityPricesFetched)
       VALUES (?, ?, 'CAD', 'ETF', ?);`,
      [symbol, name, TODAY.toSQL({ includeOffset: false })],
    );
    securityIDs.push(insertId);
  }

  for (let day = START.minus({ days: 7 }); day <= TODAY; day = day.plus({ days: 1 })) {
    if (!isWeekday(day)) continue;
    for (const [index, security] of SECURITIES.entries())
      await querySql("INSERT INTO securityPrice (securityID, priceDate, priceClose) VALUES (?, ?, ?);", [
        securityIDs[index],
        day.toISODate(),
        closeOn(security, day),
      ]);
  }

  const activity = (date, type, fields = {}) =>
    querySql("INSERT INTO portfolioActivity SET ?;", [
      { portfolioAccountID: accountID, activityDate: date.toISODate(), activityType: type, ...fields },
    ]);
  const shares = new Map(securityIDs.map((id) => [id, 0]));
  let cash = 0;
  for (let month = START; month <= TODAY; month = month.plus({ months: 1 })) {
    const depositDay = month.set({ day: 3 });
    if (depositDay > TODAY) break;
    await activity(depositDay, "deposit", { activityAmount: DEPOSIT, activityMemo: "Contribution" });
    cash += DEPOSIT;
    const buyDay = nextWeekday(depositDay.plus({ days: 1 }));
    if (buyDay > TODAY) continue;
    const budget = cash / SECURITIES.length;
    for (const [index, security] of SECURITIES.entries()) {
      const price = closeOn(security, buyDay);
      const quantity = Math.floor(budget / price);
      cash = round(cash - quantity * price, 2);
      shares.set(securityIDs[index], shares.get(securityIDs[index]) + quantity);
      await activity(buyDay, "buy", {
        securityID: securityIDs[index],
        activityQuantity: quantity,
        activityPrice: price,
        activityAmount: -round(quantity * price, 2),
      });
    }
    // Each quarter's dividends on the last weekday of March, June, September and December
    if (month.month % 3 === 0) {
      let payDay = month.endOf("month").startOf("day");
      while (!isWeekday(payDay)) payDay = payDay.minus({ days: 1 });
      if (payDay > TODAY) continue;
      for (const [index, [, , , , , perShare]] of SECURITIES.entries()) {
        const amount = round(shares.get(securityIDs[index]) * perShare, 2);
        cash += amount;
        await activity(payDay, "dividend", { securityID: securityIDs[index], activityAmount: amount });
      }
    }
  }

  const date = TODAY.toISODate();
  const recording = {
    recordedOn: date,
    snapshot: await portfolio.snapshot(date),
    holdingHistory: await portfolio.holdingHistory(date, null),
    balances: await portfolio.balances(date),
    accounts: await portfolio.readAccounts(),
  };
  fs.writeFileSync(OUTPUT, `${JSON.stringify(recording)}\n`);
  console.log(`Recorded the sample Portfolio on ${date}: ${path.relative(process.cwd(), OUTPUT)}`);
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => process.exit());
