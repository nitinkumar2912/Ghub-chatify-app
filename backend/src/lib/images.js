import cloudinary from "./cloudinary.js";
import { ENV } from "./env.js";
import { HttpError } from "./errors.js";
import { logger } from "./logger.js";

const MAX_BYTES = 8 * 1024 * 1024;
const ROOT_FOLDER = "mingle";

// The data URL's own type is only a claim, so check the first bytes of the file.
export function looksLikeImage(bytes) {
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  const isWebp =
    bytes.subarray(0, 4).toString("latin1") === "RIFF" &&
    bytes.subarray(8, 12).toString("latin1") === "WEBP";
  return isJpeg || isPng || isWebp;
}

export async function uploadImage(dataUrl, folder, transformation) {
  const bytes = Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
  if (bytes.length > MAX_BYTES) throw new HttpError(413, "Images must be smaller than 8 MB");
  if (!looksLikeImage(bytes)) throw new HttpError(400, "Choose a JPEG, PNG, or WebP image");
  if (!ENV.CLOUDINARY_API_SECRET) throw new HttpError(503, "Image sharing is not set up yet");
  try {
    const upload = await cloudinary.uploader.upload(dataUrl, {
      folder: `${ROOT_FOLDER}/${folder}`,
      resource_type: "image",
      allowed_formats: ["jpg", "png", "webp"],
      ...(transformation ? { transformation: [transformation] } : {}),
    });
    return upload.secure_url;
  } catch (error) {
    logger.error("image_upload_failed", error);
    throw new HttpError(502, "Could not upload this image");
  }
}

/** Finds the Cloudinary id in a URL like .../image/upload/v123/mingle/avatars/abc.jpg */
export function publicIdFromUrl(url) {
  const cloud = ENV.CLOUDINARY_CLOUD_NAME;
  if (!url || !cloud || !url.startsWith(`https://res.cloudinary.com/${cloud}/image/upload/`))
    return null;
  return url.match(/\/upload\/(?:[^/]+\/)*?v\d+\/(.+)\.[a-z]+$/i)?.[1] ?? null;
}

export async function deleteImage(url) {
  const publicId = publicIdFromUrl(url);
  if (!publicId) return;
  try {
    await cloudinary.uploader.destroy(publicId, { invalidate: true });
  } catch (error) {
    logger.error("image_delete_failed", error, { publicId });
  }
}
