const MAX_BYTES = 8 * 1024 * 1024;
export const IMAGE_TYPES = "image/jpeg,image/png,image/webp";

/** Shrinks a photo in the browser, so uploads are fast and location data is removed. */
export async function compressImage(file, { maxSize, quality }) {
  if (!IMAGE_TYPES.split(",").includes(file.type))
    throw new Error("Choose a JPEG, PNG, or WebP image");
  if (file.size > MAX_BYTES) throw new Error("Images must be smaller than 8 MB");

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Could not open this image");
  }
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  // JPEG has no transparency. Without this, transparent areas turn black.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", quality);
}
