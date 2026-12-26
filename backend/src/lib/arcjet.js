import arcjet, { detectBot, shield } from "@arcjet/node";
import { ENV } from "./env.js";

// Request limits live in rateLimits.js. Arcjet adds attack and bot detection when a key is set.
const aj = ENV.ARCJET_KEY
  ? arcjet({
      key: ENV.ARCJET_KEY,
      rules: [
        shield({ mode: "LIVE" }),
        detectBot({ mode: "LIVE", allow: ["CATEGORY:SEARCH_ENGINE"] }),
      ],
    })
  : null;

export default aj;
