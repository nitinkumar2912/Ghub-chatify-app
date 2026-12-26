import mongoose from "mongoose";
import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { createApp } from "./app.js";
import { connectDatabase } from "./lib/db.js";
import { checkEnvironment, ENV } from "./lib/env.js";
import { logger } from "./lib/logger.js";
import { prepareDatabase } from "./lib/prepareDatabase.js";
import { createSocketServer } from "./socket.js";

// A bug in one request must not disconnect everyone else.
process.on("unhandledRejection", (error) =>
  logger.error("unhandled_rejection", error, { stack: error?.stack }),
);

for (const warning of checkEnvironment()) logger.warn("configuration", { warning });

mongoose.set("autoIndex", false);
const app = createApp();
const httpServer = createServer(app);
const io = createSocketServer(httpServer);
app.set("io", io);

// Listen first: Render waits for an open port, and requests wait briefly for the database.
httpServer.listen(ENV.PORT, () => logger.info("server_listening", { port: ENV.PORT }));

async function shutdown(signal) {
  logger.info("shutting_down", { signal });
  io.close();
  // Gives disconnect handlers time to save "last seen".
  await sleep(300);
  await mongoose.disconnect();
  process.exit(0);
}
for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => shutdown(signal));

await connectDatabase(ENV.MONGO_URI);
await prepareDatabase();
