const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });
const db = require("./db/db.js");

const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const passport = require("passport");
const session = require("express-session");
const MySQLStore = require("express-mysql-session")(session);
const { connectionInfo } = require("./db/db.js");
const multer = require("multer");
const cookieParser = require("cookie-parser");

const authRoute = require("./Routes/Auth.route.js");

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

app.use(multer().none());

app.use(cookieParser());

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Use morgan to log requests in development environment only
if (process.env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Passport / session setup

const sessionStore = new MySQLStore({
  host: connectionInfo.host,
  port: connectionInfo.port,
  user: connectionInfo.user,
  password: connectionInfo.password,
  database: connectionInfo.database,
  clearExpired: true,
  checkExpirationInterval: 900000,
});

app.use(
  session({
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 1000 * 60 * 60 * 24 * 7, // 1 week
    },
  })
);

app.use(passport.authenticate("session"));

app.use(authRoute);

// here we validate the API key,
// by mounting this middleware to /api
// meaning only paths prefixed with "/api"
// will cause this middleware to be invoked

// app.use("/api", apiKeyRestriction);

app.use("/api", (req, res, next) => {
  req.isAuthenticated() ? next() : res.status(401).json("Unauthorized");
});

// we now can assume the api key is valid,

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
