import assert from "node:assert/strict";
import test from "node:test";

process.env.NODE_ENV = "test";
process.env.CLOUDINARY_CLOUD_NAME = "demo";
const { looksLikeImage, publicIdFromUrl } = await import("../../src/lib/images.js");

test("recognises real image bytes and rejects a renamed file", () => {
  assert.equal(looksLikeImage(Buffer.from([0xff, 0xd8, 0xff, 0xe0])), true);
  assert.equal(looksLikeImage(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d])), true);
  assert.equal(looksLikeImage(Buffer.from("RIFF0000WEBPVP8 ")), true);
  assert.equal(looksLikeImage(Buffer.from("<svg onload=alert(1)>")), false);
});

test("finds the Cloudinary id only for images in our own account", () => {
  const base = "https://res.cloudinary.com/demo/image/upload";
  assert.equal(publicIdFromUrl(`${base}/v17/mingle/avatars/abc.jpg`), "mingle/avatars/abc");
  assert.equal(publicIdFromUrl(`${base}/v17/legacy.png`), "legacy");
  assert.equal(publicIdFromUrl("https://res.cloudinary.com/other/image/upload/v1/a.jpg"), null);
  assert.equal(publicIdFromUrl(""), null);
});
