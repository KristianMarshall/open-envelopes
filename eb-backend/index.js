const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const db = require("./db/db.js");

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const PassportService = require("./Services/passport.service");
const SessionChallengeStore =
  require("passport-fido2-webauthn").SessionChallengeStore;

const routes = require("./Routes/index.js");
const compression = require("compression");
const {
  compressFilter,
  rateLimiter,
  apiKeyRestriction,
  errorHandler,
} = require("./Middleware");
const { default: helmet } = require("helmet");

const app = express();
const port = process.env.PORT;
const corsOrigin = process.env.CORS_ORIGIN.split(",");

//Middleware
app.use(compression({ filter: compressFilter }));

app.use(cors({ origin: corsOrigin, credentials: true }));

app.use(helmet());
app.use(rateLimiter);

// Use morgan to log requests in development environment only
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Passport
const passportService = new PassportService();
const store = new SessionChallengeStore();

passportService.init(store);

// here we validate the API key,
// by mounting this middleware to /api
// meaning only paths prefixed with "/api"
// will cause this middleware to be invoked

app.use("/api", apiKeyRestriction);

// we now can assume the api key is valid,

// parse json request body
app.use(express.json());

// Added all of our routes
for (const route in routes) {
  app.use("/api", routes[route]);
}

app.use(errorHandler);

// 404 middleware
app.use(function (req, res) {
  res.status(404);
  res.send({ error: "Sorry, can't find that" });
});

async function startServer() {
  await db.connectDatabase();

  app.listen(port, () => {
    console.log(`listening on port ${port}`);
  });
}

startServer();
