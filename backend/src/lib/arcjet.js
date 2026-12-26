import arcjet, { detectBot, shield } from "@arcjet/node";
import { ENV } from "./env.js";

// Request limits live in rateLimits.js. Arcjet adds attack and bot detection when a key is set.
const aj = ENV.ARCJET_KEY
  ? arcjet({
      key: ENV.ARCJET_KEY,
      // A blocked bot is remembered for a minute. With the address alone, that would also block
      // the people who share its network, so the browser is part of the identity.
      characteristics: ["ip.src", 'http.request.headers["user-agent"]'],
      rules: [
        shield({ mode: "LIVE" }),
        detectBot({ mode: "LIVE", allow: ["CATEGORY:SEARCH_ENGINE"] }),
      ],
    })
  : null;

export default aj;
