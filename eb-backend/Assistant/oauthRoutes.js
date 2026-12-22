// JSON routes under /api/oauth, behind the app's session gate, that the SPA
// uses for two things:
//  - the consent page (/connect/:uid): the provider redirected the browser
//    there with an interaction. GET says who is asking and for what, confirm
//    and abort finish it. Each answers { redirectTo }: the provider's resume
//    URL, which the page navigates to (it ends at the client's redirect URI).
//    Confirm may send { readOnly: true }: the grant then refuses budget:write
//    (oidc-provider's rejectResourceScope), so no token from it, refresh
//    tokens included, carries it.
//  - Settings > Connected apps: the grants of the signed-in user, and revoking
//    one (its refresh tokens go at once; an access token lives until it expires).
const express = require("express");
const { asyncHandler } = require("../Middleware");
const ApiError = require("../utils/ApiError");
const { querySql } = require("../db/db");
const { SCOPES } = require("./oauth");

const split = (scope) => String(scope ?? "").split(" ").filter(Boolean);
const budgetScopes = (scope) => split(scope).filter((s) => SCOPES.includes(s));

/** A stored grant's budget scopes for the resource: granted less refused */
const grantScopes = (grant, resource) => {
  const refused = split(grant.rejected?.resources?.[resource]);
  return budgetScopes(grant.resources?.[resource]).filter((s) => !refused.includes(s));
};

const oauthRoutes = ({ provider, mcpUrl }) => {
  const router = express.Router();

  // The interaction this browser is in (its cookie) must be the one asked for
  const getDetails = async (req, res) => {
    let details;
    try {
      details = await provider.interactionDetails(req, res);
    } catch {
      details = undefined;
    }
    if (details?.uid !== req.params.uid)
      throw new ApiError(
        404,
        "This request has expired. Start again from the app that asked.",
      );
    return details;
  };

  router.get(
    "/oauth/interaction/:uid",
    asyncHandler(async (req, res) => {
      const details = await getDetails(req, res);
      // The app's session is the sign-in: finish that step at once, then the
      // provider sends the browser back here for consent
      if (details.prompt.name === "login") {
        const redirectTo = await provider.interactionResult(req, res, {
          login: { accountId: String(req.user.userID) },
        });
        return res.send({ redirectTo });
      }
      const clientId = details.params.client_id;
      const client = await provider.Client.find(clientId);
      res.send({
        clientName: client?.clientName ?? clientId,
        scopes: budgetScopes(details.params.scope),
      });
    }),
  );

  router.post(
    "/oauth/interaction/:uid/confirm",
    asyncHandler(async (req, res) => {
      const readOnly = req.body?.readOnly ?? false;
      if (typeof readOnly !== "boolean")
        throw new ApiError(400, "readOnly must be true or false");
      const { prompt, params, grantId } = await getDetails(req, res);
      const grant = grantId
        ? await provider.Grant.find(grantId)
        : new provider.Grant({
            accountId: String(req.user.userID),
            clientId: params.client_id,
          });
      if (prompt.details.missingOIDCScope)
        grant.addOIDCScope(prompt.details.missingOIDCScope.join(" "));
      for (const [resource, scopes] of Object.entries(
        prompt.details.missingResourceScopes ?? {},
      )) {
        const allowed = readOnly
          ? scopes.filter((scope) => scope !== "budget:write")
          : scopes;
        if (allowed.length) grant.addResourceScope(resource, allowed.join(" "));
        if (readOnly) grant.rejectResourceScope(resource, "budget:write");
      }
      const redirectTo = await provider.interactionResult(
        req,
        res,
        { consent: { grantId: await grant.save() } },
        { mergeWithLastSubmission: true },
      );
      res.send({ redirectTo });
    }),
  );

  router.post(
    "/oauth/interaction/:uid/abort",
    asyncHandler(async (req, res) => {
      await getDetails(req, res);
      const redirectTo = await provider.interactionResult(
        req,
        res,
        { error: "access_denied", error_description: "The user denied access" },
        { mergeWithLastSubmission: false },
      );
      res.send({ redirectTo });
    }),
  );

  router.get(
    "/oauth/grants",
    asyncHandler(async (req, res) => {
      const rows = await querySql(
        `SELECT id, payload FROM oauthStore WHERE model = 'Grant'
         AND (expiresAt IS NULL OR expiresAt > ?)`,
        [Math.floor(Date.now() / 1000)],
      );
      const grants = rows
        .map((row) => ({ id: row.id, ...JSON.parse(row.payload) }))
        .filter((grant) => grant.accountId === String(req.user.userID))
        .sort((a, b) => b.iat - a.iat);
      res.send(
        await Promise.all(
          grants.map(async (grant) => {
            // A client whose metadata document can't be fetched is shown by its ID
            const client = await provider.Client.find(grant.clientId).catch(
              () => undefined,
            );
            return {
              id: grant.id,
              clientName: client?.clientName ?? grant.clientId,
              scopes: grantScopes(grant, mcpUrl),
              // Read only was chosen on the consent page
              readOnly: split(grant.rejected?.resources?.[mcpUrl]).includes(
                "budget:write",
              ),
              createdAt: new Date(grant.iat * 1000).toISOString(),
            };
          }),
        ),
      );
    }),
  );

  router.delete(
    "/oauth/grants/:id",
    asyncHandler(async (req, res) => {
      const grant = await provider.Grant.find(req.params.id);
      if (!grant || grant.accountId !== String(req.user.userID))
        throw new ApiError(404, "Connected app not found");
      await provider.RefreshToken.revokeByGrantId(grant.jti);
      await grant.destroy();
      res.send({ id: grant.jti });
    }),
  );

  return router;
};

module.exports = { oauthRoutes, grantScopes };
