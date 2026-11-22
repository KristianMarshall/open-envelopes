// Signed-in portfolio account and activity endpoints.
const router = require("express").Router();
const { DateTime } = require("luxon");
const { asyncHandler } = require("../Middleware");
const { parseId, parseIdList, parseISODate } = require("../utils/common");
const portfolio = require("../db/queries/Portfolio.queries");
const netWorth = require("../db/queries/PortfolioNetWorth.queries");
const { refreshPrices, saveManualPrice } = require("../db/queries/PortfolioPrices.queries");
const { search } = require("../Services/prices.service");
const ApiError = require("../utils/ApiError");

const asOf = (req) => parseISODate(req.query.date ?? DateTime.now().toISODate(), "Enter a valid portfolio date.");
router.get("/portfolio", asyncHandler(async (req, res) => res.json(await portfolio.snapshot(asOf(req)))));
router.get("/portfolio/balances", asyncHandler(async (req, res) => res.json(await portfolio.snapshot(asOf(req), true))));
router.route("/portfolio/accounts")
  .get(asyncHandler(async (_req, res) => res.json(await portfolio.readAccounts())))
  .post(asyncHandler(async (req, res) => res.json(await portfolio.saveAccount(req.body, req.eventSourceID, true))))
  .patch(asyncHandler(async (req, res) => res.json(await portfolio.saveAccount(req.body, req.eventSourceID, false))));
router.post("/portfolio/securities", asyncHandler(async (req, res) => res.json(await portfolio.saveSecurity(req.body, req.eventSourceID))));
router.route("/portfolio/activity")
  .post(asyncHandler(async (req, res) => res.json(await portfolio.saveActivity(req.body, req.eventSourceID, true))))
  .patch(asyncHandler(async (req, res) => res.json(await portfolio.saveActivity(req.body, req.eventSourceID, false))))
  .delete(asyncHandler(async (req, res) => {
    const ids = req.body?.ids === undefined ? [parseId(req.body?.activityID)] : parseIdList(req.body.ids);
    res.json(await portfolio.deleteActivities(ids, req.eventSourceID));
  }));

router.get("/portfolio/search", asyncHandler(async (req, res) => {
  try {
    res.json(await search(req.query.q));
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(503, "Price search is unavailable. Enter a symbol manually.");
  }
}));
router.post("/portfolio/refresh", asyncHandler(async (req, res) => {
  const date = parseISODate(req.body?.date, "Enter a valid portfolio date.");
  if (date > DateTime.now().plus({ days: 1 }).toISODate()) throw new ApiError(400, "Cannot fetch future prices.");
  const result = await refreshPrices(date, req.body?.force === true, req.eventSourceID);
  await netWorth.syncLinked(date);
  res.json(result);
}));
router.put("/portfolio/price", asyncHandler(async (req, res) => {
  const id = parseId(req.body?.securityID);
  const date = parseISODate(req.body?.priceDate, "Enter a valid price date.");
  const { priceClose } = req.body;
  if (typeof priceClose !== "number" || !Number.isFinite(priceClose) || priceClose < 0.0001 || priceClose >= 1e10)
    throw new ApiError(400, "Enter a positive closing price.");
  const result = await saveManualPrice(id, date, priceClose, req.eventSourceID);
  await netWorth.syncLinked(DateTime.now().toISODate());
  res.json(result);
}));

const linkPath = "/portfolio/accounts/:id/net-worth";
const linkId = (req) => parseId(req.params.id);
const itemId = (req) => parseId(req.body?.netWorthCatID);
const today = (req) => {
  const date = parseISODate(req.body?.today, "Enter today's local date.");
  const server = DateTime.now();
  if (date < server.minus({ days: 1 }).toISODate() || date > server.plus({ days: 1 }).toISODate())
    throw new (require("../utils/ApiError"))(400, "Enter today's local date.");
  return date;
};
router.post(`${linkPath}/preview`, asyncHandler(async (req, res) => res.json(await netWorth.changeLink(linkId(req), itemId(req), today(req), null, req.eventSourceID, true))));
router.put(linkPath, asyncHandler(async (req, res) => res.json(await netWorth.changeLink(linkId(req), itemId(req), today(req), req.body?.token, req.eventSourceID))));
router.delete(linkPath, asyncHandler(async (req, res) => res.json(await netWorth.changeLink(linkId(req), null, null, null, req.eventSourceID))));
router.post("/portfolio/net-worth/sync", asyncHandler(async (req, res) => res.json(await netWorth.syncLinked(today(req), req.eventSourceID))));

module.exports = router;
