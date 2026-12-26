import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { databaseIsReady, waitForDatabase } from "./lib/db.js";
import { ENV } from "./lib/env.js";
import { HttpError } from "./lib/errors.js";
import { logger } from "./lib/logger.js";
import { isOriginAllowed } from "./lib/origin.js";
import { apiLimiter } from "./lib/rateLimits.js";
import authRoutes from "./routes/auth.route.js";
import messageRoutes from "./routes/message.route.js";

const frontendDist = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../frontend/dist",
);
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const COLD_START_WAIT_MS = 8_000;
const socketOrigins = ENV.ALLOWED_ORIGINS.map((origin) => origin.replace(/^http/, "ws"));

/** Says that the server is awake. It never waits for the database, so uptime monitors can use it. */
function health(_req, res) {
  res.set("Cache-Control", "no-store");
  return res.status(200).json({ ok: true });
}

/** Says whether requests can be answered, which also needs the database. */
function readiness(_req, res) {
  const ready = databaseIsReady();
  res.set("Cache-Control", "no-store");
  return res.status(ready ? 200 : 503).json({
    status: ready ? "ok" : "starting",
    database: ready ? "connected" : "disconnected",
    uptimeSeconds: Math.floor(process.uptime()),
  });
}

function serveFrontend(app) {
  if (!fs.existsSync(path.join(frontendDist, "index.html"))) return;
  // Vite puts a content hash in these names, so a changed file always has a new name.
  app.use(
    "/assets",
    express.static(path.join(frontendDist, "assets"), { immutable: true, maxAge: "1y" }),
  );
  app.get("/sw.js", (_req, res) => {
    // An old service worker would keep serving an old version of the app.
    res.set("Cache-Control", "no-cache");
    return res.sendFile(path.join(frontendDist, "sw.js"));
  });
  app.use(express.static(frontendDist, { maxAge: "1h", index: false }));
  app.get("*", (req, res, next) => {
    // A missing file must be a 404. Sending index.html for it confuses browsers and crawlers.
    if (path.extname(req.path)) return next();
    res.set("Cache-Control", "no-cache");
    return res.sendFile(path.join(frontendDist, "index.html"));
  });
}

// eslint-disable-next-line no-unused-vars -- Express recognises error handlers by their 4 arguments
function handleError(error, req, res, _next) {
  if (res.headersSent) return;
  if (error instanceof HttpError) {
    return res.status(error.status).json({ message: error.message, code: error.code });
  }
  if (error.type === "entity.too.large")
    return res.status(413).json({ message: "That request is too large" });
  if (error.type === "entity.parse.failed")
    return res.status(400).json({ message: "The request is not valid JSON" });
  if (error.status >= 400 && error.status < 500)
    return res.status(error.status).json({ message: "Invalid request" });
  logger.error("request_failed", error, {
    method: req.method,
    path: req.path,
    stack: error.stack,
  });
  return res.status(500).json({ message: "Something went wrong on our side. Please try again." });
}

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", ENV.isProduction ? 1 : false);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "blob:", "https://res.cloudinary.com"],
          fontSrc: ["'self'", "data:"],
          connectSrc: ["'self'", ...ENV.ALLOWED_ORIGINS, ...socketOrigins],
          objectSrc: ["'none'"],
          frameAncestors: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
        },
      },
    }),
  );
  // Before the rate limits and sign-in checks, so a monitor is never turned away.
  app.get("/health", health);
  app.get("/api/health", readiness);

  const api = express.Router();
  api.use(cors({ origin: ENV.ALLOWED_ORIGINS, credentials: true }));
  api.use((req, _res, next) => {
    const allowed =
      SAFE_METHODS.has(req.method) ||
      isOriginAllowed(req.get("origin"), req.get("host"), ENV.ALLOWED_ORIGINS);
    next(allowed ? undefined : new HttpError(403, "Request origin is not allowed"));
  });
  api.use(apiLimiter, cookieParser());
  api.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  api.use((_req, res, next) => {
    if (databaseIsReady()) return next();
    waitForDatabase(COLD_START_WAIT_MS).then((ready) => {
      if (ready) return next();
      res.set("Retry-After", "3");
      next(new HttpError(503, "The server is still waking up. Please try again.", "STARTING"));
    }, next);
  });
  api.use("/auth", authRoutes);
  api.use("/messages", messageRoutes);
  api.use((_req, _res, next) => next(new HttpError(404, "API route not found")));
  app.use("/api", api);

  if (ENV.isProduction) serveFrontend(app);
  app.use((_req, _res, next) => next(new HttpError(404, "Not found")));
  app.use(handleError);
  return app;
}
