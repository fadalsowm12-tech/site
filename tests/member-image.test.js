"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const sharp = require("sharp");
const {
  MAX_MEMBER_IMAGE_BYTES,
  MemberImageError,
  normalizeMemberImage
} = require("../server/member-image");

test("valid photo formats are resized and normalized to WebP", async () => {
  const input = await sharp({
    create: { width: 2400, height: 1200, channels: 3, background: "#805030" }
  }).jpeg().toBuffer();
  const normalized = await normalizeMemberImage(input);
  const metadata = await sharp(normalized.imageData).metadata();

  assert.equal(normalized.mediaType, "image/webp");
  assert.equal(metadata.format, "webp");
  assert.equal(metadata.width, 2048);
  assert.equal(metadata.height, 1024);
});

test("invalid or unsupported member image content is rejected", async () => {
  await assert.rejects(
    normalizeMemberImage(Buffer.from("<svg></svg>", "utf8")),
    { name: "MemberImageError", status: 400 }
  );
  await assert.rejects(
    normalizeMemberImage(Buffer.alloc(0)),
    { name: "MemberImageError", status: 400 }
  );
});

test("member image uploads are limited to five MiB", async () => {
  await assert.rejects(
    normalizeMemberImage(Buffer.alloc(MAX_MEMBER_IMAGE_BYTES + 1)),
    { name: "MemberImageError", status: 413, message: "La photo ne doit pas dépasser 5 Mo." }
  );
});
