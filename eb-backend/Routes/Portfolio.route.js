// The Portfolio API (/api/portfolio/*): the page's snapshot and the Accounts
// panel's balances, investment accounts, securities, activities, price
// search, refresh and manual prices, the Net Worth link and the funding
// envelope. Writes that change a value (activities, prices, the funding
// envelope) then sync the linked Net Worth items.
const router = require("express").Router();
const { DateTime } = require("luxon");
const { asyncHandler } = require("../Middleware");
const { parseId, parseIdList, parseISODate } = require("../utils/common");
const ApiError = require("../utils/ApiError");
const portfolio = require("../db/queries/Portfolio.queries");
const netWorth = require("../db/queries/PortfolioNetWorth.queries");
const { portfolioFunding } = require("../db/queries");
const {
  refreshPrices,
  saveManualPrice,
} = require("../db/queries/PortfolioPrices.queries");
const { search } = require("../Services/prices.service");

/** The `date` query value (the page's date), or the server's date. */
const asOf = (req) =>
  parseISODate(
    req.query.date ?? DateTime.now().toISODate(),
    "Enter a valid portfolio date."
  );

/**
 * The body's `today`, the user's local date, which must be within a day of
 * the server's date.
 */
function localToday(req) {
  const message = "Enter today's local date.";
  const today = parseISODate(req.body?.today, message);
  const now = DateTime.now();
  const earliest = now.minus({ days: 1 }).toISODate();
  const latest = now.plus({ days: 1 }).toISODate();
  if (today < earliest || today > latest) throw new ApiError(400, message);
  return today;
}

/** The IDs of a DELETE: `{ ids: [...] }` or `{ activityID }`. */
const activityIDs = (body) =>
  body?.ids === undefined
    ? [parseId(body?.activityID, "Invalid activity ID.")]
    : parseIdList(body.ids, "Invalid activity IDs.");

/** A manual price: a number from 0.0001 up to the column's size. */
function closingPrice(value) {
  const valid =
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0.0001 &&
    value < 1e10;
  if (!valid) throw new ApiError(400, "Enter a positive closing price.");
  return value;
}

router.get(
  "/portfolio",
  asyncHandler(async (req, res) => {
    res.json(await portfolio.snapshot(asOf(req)));
  })
);

router.get(
  "/portfolio/balances",
  asyncHandler(async (req, res) => {
    res.json(await portfolio.balances(asOf(req)));
  })
);

router
  .route("/portfolio/accounts")
  .get(
    asyncHandler(async (_req, res) => {
      res.json(await portfolio.readAccounts());
    })
  )
  .post(
    asyncHandler(async (req, res) => {
      // `today` is the date of a starting balance's deposit
      const today = req.body?.startingBalance ? localToday(req) : undefined;
      res.json(
        await portfolio.saveAccount(req.body, req.eventSourceID, true, today)
      );
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      res.json(await portfolio.saveAccount(req.body, req.eventSourceID, false));
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      res.json(await portfolio.deleteAccount(req.body, req.eventSourceID));
    })
  );

router.post(
  "/portfolio/securities",
  asyncHandler(async (req, res) => {
    res.json(await portfolio.saveSecurity(req.body, req.eventSourceID));
  })
);

// Each write takes the body's `today` for the Net Worth sync that follows it
router
  .route("/portfolio/activity")
  .post(
    asyncHandler(async (req, res) => {
      const today = localToday(req);
      const saved = await portfolio.saveActivity(
        req.body,
        req.eventSourceID,
        true
      );
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(saved);
    })
  )
  .patch(
    asyncHandler(async (req, res) => {
      const today = localToday(req);
      const saved = await portfolio.saveActivity(
        req.body,
        req.eventSourceID,
        false
      );
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(saved);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const ids = activityIDs(req.body);
      const today = localToday(req);
      const result = await portfolio.deleteActivities(ids, req.eventSourceID);
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(result);
    })
  );

router.get(
  "/portfolio/search",
  asyncHandler(async (req, res) => {
    try {
      res.json(await search(req.query.q));
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        503,
        "Price search is unavailable. Enter a symbol manually."
      );
    }
  })
);

// The sync's events go to every tab, the asking one too: Net Worth calls this
// when it opens and shows the entries it writes
router.post(
  "/portfolio/refresh",
  asyncHandler(async (req, res) => {
    const date = parseISODate(req.body?.date, "Enter a valid portfolio date.");
    if (date > DateTime.now().plus({ days: 1 }).toISODate())
      throw new ApiError(400, "Cannot fetch future prices.");
    const force = req.body?.force === true;
    const result = await refreshPrices(date, force, req.eventSourceID);
    await netWorth.syncLinked(date);
    res.json(result);
  })
);

router.put(
  "/portfolio/price",
  asyncHandler(async (req, res) => {
    const securityID = parseId(req.body?.securityID);
    const date = parseISODate(req.body?.priceDate, "Enter a valid price date.");
    const close = closingPrice(req.body?.priceClose);
    const result = await saveManualPrice(
      securityID,
      date,
      close,
      req.eventSourceID
    );
    await netWorth.syncLinked(DateTime.now().toISODate(), req.eventSourceID);
    res.json(result);
  })
);

// --- The Net Worth link -----------------------------------------------------

const LINK_PATH = "/portfolio/accounts/:id/net-worth";
const accountID = (req) => parseId(req.params.id);
const itemID = (req) => parseId(req.body?.netWorthCatID);

router.post(
  `${LINK_PATH}/preview`,
  asyncHandler(async (req, res) => {
    res.json(
      await netWorth.previewLink(accountID(req), itemID(req), localToday(req))
    );
  })
);

router
  .route(LINK_PATH)
  .put(
    asyncHandler(async (req, res) => {
      res.json(
        await netWorth.link(
          accountID(req),
          itemID(req),
          localToday(req),
          req.body?.token,
          req.eventSourceID
        )
      );
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      res.json(await netWorth.unlink(accountID(req), req.eventSourceID));
    })
  );

// --- The funding envelope ---------------------------------------------------

const FUNDING_PATH = "/portfolio/accounts/:id/funding";

router.get(
  `${FUNDING_PATH}/preview`,
  asyncHandler(async (req, res) => {
    res.json(
      await portfolioFunding.previewFunding(
        accountID(req),
        parseId(req.query.categoryID, "Choose an envelope.")
      )
    );
  })
);

// Linking or unlinking changes the account's cash history, so its Net Worth
// entries follow
router
  .route(FUNDING_PATH)
  .put(
    asyncHandler(async (req, res) => {
      const today = localToday(req);
      const result = await portfolioFunding.linkFunding(
        accountID(req),
        parseId(req.body?.categoryID, "Choose an envelope."),
        req.eventSourceID
      );
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(result);
    })
  )
  .delete(
    asyncHandler(async (req, res) => {
      const today = localToday(req);
      const result = await portfolioFunding.unlinkFunding(
        accountID(req),
        req.eventSourceID
      );
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(result);
    })
  );

router.post(
  "/portfolio/net-worth/sync",
  asyncHandler(async (req, res) => {
    res.json(await netWorth.syncLinked(localToday(req), req.eventSourceID));
  })
);

module.exports = router;
