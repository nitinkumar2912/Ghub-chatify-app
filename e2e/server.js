// Runs the production build against a throwaway local database, and keeps emails in memory.
const http = require("node:http");

const mongoose = require("../backend/node_modules/mongoose");

const MONGO = process.env.MONGO_TEST_URI || "mongodb://127.0.0.1:27018";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(MONGO))
  throw new Error("This script drops its database, so MONGO_TEST_URI must be a local server.");
Object.assign(process.env, {
  NODE_ENV: "production",
  PORT: "3100",
  MONGO_URI: `${MONGO.replace(/\/$/, "")}/mingle_e2e`,
  JWT_SECRET: "e2e-secret-that-is-long-enough-to-use",
  CLIENT_URL: "http://localhost:3100",
  RENDER_EXTERNAL_URL: "http://localhost:3100",
  CLIENT_IP_HEADER: "x-test-ip",
  COOKIE_SAME_SITE: "lax",
  EMAIL_VERIFICATION_REQUIRED: "true",
  EMAIL_FROM: "hello@mingle.test",
  EMAIL_FROM_NAME: "mingle",
  BREVO_API_KEY: "e2e",
  // Set but empty, so that real keys in backend/.env are never used by a test.
  RESEND_API_KEY: "",
  ARCJET_KEY: "",
  CLOUDINARY_CLOUD_NAME: "",
  CLOUDINARY_API_KEY: "",
  CLOUDINARY_API_SECRET: "",
});

const inbox = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith("https://api.brevo.com/")) return realFetch(url, options);
  const { to, textContent } = JSON.parse(options.body);
  inbox.push({ to: to[0].email, text: textContent });
  return Response.json({ messageId: "e2e" });
};
http
  .createServer((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify(inbox));
  })
  .listen(3101, "127.0.0.1");

(async () => {
  const connection = await mongoose.createConnection(process.env.MONGO_URI).asPromise();
  await connection.dropDatabase();
  await connection.close();
  await import("../backend/src/server.js");
})();
