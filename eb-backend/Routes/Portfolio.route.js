// The Portfolio API (/api/portfolio/*): the page's snapshot, each holding's
// history, a security's price chart and the Accounts panel's balances, investment accounts, securities, activities, price
// search, refresh and manual prices, the Net Worth link and the funding
// envelope. Writes that change a value (activities, prices, the funding
// envelope) then sync the linked Net Worth items.
const router = require("express").Router();
const { DateTime } = require("luxon");
const { asyncHandler } = require("../Middleware");
const {
  parseId,
  parseIdList,
  parseISODate,
  localToday,
} = require("../utils/common");
const ApiError = require("../utils/ApiError");
const portfolio = require("../db/queries/Portfolio.queries");
const netWorth = require("../db/queries/PortfolioNetWorth.queries");
const { portfolioFunding } = require("../db/queries");
const {
  refreshPrices,
  saveManualPrice,
} = require("../db/queries/PortfolioPrices.queries");
const {
  isPriceRange,
  priceHistory,
  search,
} = require("../Services/prices.service");

/** The `date` query value (the page's date), or the server's date. */
const asOf = (req) =>
  parseISODate(
    req.query.date ?? DateTime.now().toISODate(),
    "Enter a valid portfolio date."
  );

/** The IDs of a DELETE: `{ ids: [...] }` or `{ activityID }`. */
const activityIDs = (body) =>
  body?.ids === undefined
    ? [parseId(body?.activityID, "Invalid activity ID.")]
    : parseIdList(body.ids, "Invalid activity IDs.");

/**
 * The rows of an undo's restore: each must carry the ID it had, so this route
 * can't add new activities.
 */
function restoredRows(body) {
  const message = "Invalid activity IDs.";
  if (!Array.isArray(body?.rows)) throw new ApiError(400, message);
  parseIdList(
    body.rows.map((row) => row?.activityID),
    message
  );
  return body.rows;
}

router.get(
  "/portfolio",
  asyncHandler(async (req, res) => {
    res.json(await portfolio.snapshot(asOf(req)));
  })
);

// Each security's daily value and cost, for one account (`account`) or all
router.get(
  "/portfolio/holding-history",
  asyncHandler(async (req, res) => {
    const accountID =
      req.query.account === undefined
        ? null
        : parseId(req.query.account, "Invalid account ID.");
    res.json(await portfolio.holdingHistory(asOf(req), accountID));
  })
);

// One security's prices over a time range (`1D` to `5Y`) up to now, or to
// `date`, for its price chart, straight from the price source: nothing is saved
router.get(
  "/portfolio/price-history",
  asyncHandler(async (req, res) => {
    const { range } = req.query;
    const securityID = parseId(req.query.security, "Invalid security ID.");
    if (!isPriceRange(range)) throw new ApiError(400, "Invalid time range.");
    const date =
      req.query.date === undefined
        ? null
        : parseISODate(req.query.date, "Enter a valid date.");
    const security = await portfolio.readSecurity(securityID);
    if (!security) throw new ApiError(404, "Security not found.");
    try {
      res.json(
        await priceHistory(
          security.securitySymbol,
          range,
          security.securityCurrency,
          date
        )
      );
    } catch (error) {
      console.warn(
        `Price chart failed for ${security.securitySymbol}: ${error.message}`
      );
      throw new ApiError(
        503,
        `Yahoo didn't answer with prices for ${security.securitySymbol}.`
      );
    }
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
      const today = req.body?.startingBalance ? localToday(req.body?.today) : undefined;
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
      const today = localToday(req.body?.today);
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
      const today = localToday(req.body?.today);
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
      const today = localToday(req.body?.today);
      const result = await portfolio.deleteActivities(ids, req.eventSourceID);
      await netWorth.syncLinked(today, req.eventSourceID);
      res.json(result);
    })
  );

// Undo of a bulk delete: the rows come back together, so a sale doesn't need
// its buy to be back first
router.post(
  "/portfolio/activity/restore",
  asyncHandler(async (req, res) => {
    const today = localToday(req.body?.today);
    const activityIDs = await portfolio.createActivities(
      restoredRows(req.body),
      req.eventSourceID
    );
    await netWorth.syncLinked(today, req.eventSourceID);
    res.json({ activityIDs });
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
    const result = await saveManualPrice(
      securityID,
      date,
      req.body?.priceClose,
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
      await netWorth.previewLink(accountID(req), itemID(req), localToday(req.body?.today))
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
          localToday(req.body?.today),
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
      const today = localToday(req.body?.today);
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
      const today = localToday(req.body?.today);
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
    res.json(await netWorth.syncLinked(localToday(req.body?.today), req.eventSourceID));
  })
);

module.exports = router;
