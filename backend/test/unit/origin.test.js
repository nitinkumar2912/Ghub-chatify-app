import assert from "node:assert/strict";
import test from "node:test";
import { isOriginAllowed } from "../../src/lib/origin.js";

const allowed = ["https://web.example.com"];

test("allows the configured frontend, the same deployment, and requests without Origin", () => {
  assert.equal(isOriginAllowed("https://web.example.com", "api.example.com", allowed), true);
  assert.equal(isOriginAllowed("https://api.example.com", "api.example.com", allowed), true);
  assert.equal(isOriginAllowed(undefined, "api.example.com", allowed), true);
});

test("rejects other sites, look-alike hosts, and malformed values", () => {
  for (const origin of [
    "https://attacker.example",
    "https://api.example.com.attacker.example",
    "null",
  ]) {
    assert.equal(isOriginAllowed(origin, "api.example.com", allowed), false, origin);
  }
});
