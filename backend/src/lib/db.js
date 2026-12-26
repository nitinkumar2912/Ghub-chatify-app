import mongoose from "mongoose";
import { setTimeout as sleep } from "node:timers/promises";
import { logger } from "./logger.js";

const MAX_RETRY_MS = 15_000;

export const databaseIsReady = () => mongoose.connection.readyState === 1;

/** Keeps trying until MongoDB answers. Mongoose itself never retries a failed first connection. */
export async function connectDatabase(uri) {
  for (let attempt = 1; ; attempt++) {
    try {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 10_000 });
      logger.info("mongo_connected", { attempt });
      return;
    } catch (error) {
      logger.error("mongo_connect_failed", new Error(error.cause?.code || error.name), { attempt });
      await sleep(Math.min(1000 * 2 ** (attempt - 1), MAX_RETRY_MS));
    }
  }
}

/** During a cold start the first requests arrive before MongoDB does, so wait a little. */
export async function waitForDatabase(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (!databaseIsReady() && Date.now() < deadline) await sleep(100);
  return databaseIsReady();
}
