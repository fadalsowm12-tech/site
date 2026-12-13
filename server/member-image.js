"use strict";

const sharp = require("sharp");

const MAX_MEMBER_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_MEMBER_IMAGE_PIXELS = 25_000_000;
const SUPPORTED_IMAGE_FORMATS = new Set([
  "avif", "bmp", "gif", "heif", "jpeg", "jp2", "jxl", "png", "tiff", "webp"
]);

class MemberImageError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = "MemberImageError";
    this.status = status;
  }
}

async function normalizeMemberImage(image) {
  if (!Buffer.isBuffer(image) || image.length === 0) {
    throw new MemberImageError("Fichier image invalide ou non pris en charge.");
  }
  if (image.length > MAX_MEMBER_IMAGE_BYTES) {
    throw new MemberImageError("La photo ne doit pas dépasser 5 Mo.", 413);
  }

  let metadata;
  try {
    metadata = await sharp(image, { limitInputPixels: MAX_MEMBER_IMAGE_PIXELS }).metadata();
  } catch {
    throw new MemberImageError("Fichier image invalide ou non pris en charge.");
  }
  if (
    !SUPPORTED_IMAGE_FORMATS.has(metadata.format)
    || !metadata.width
    || !metadata.height
    || metadata.width * metadata.height > MAX_MEMBER_IMAGE_PIXELS
  ) {
    throw new MemberImageError("Fichier image invalide ou non pris en charge.");
  }

  let imageData;
  try {
    imageData = await sharp(image, { limitInputPixels: MAX_MEMBER_IMAGE_PIXELS })
      .rotate()
      .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new MemberImageError("Fichier image invalide ou non pris en charge.");
  }
  return { mediaType: "image/webp", imageData };
}

module.exports = { MAX_MEMBER_IMAGE_BYTES, MemberImageError, normalizeMemberImage };
