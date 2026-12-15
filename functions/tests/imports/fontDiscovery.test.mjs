import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { detectContentSignature } = require("../../lib/imports/discovery/contentSignature.js");
const { classifyRole } = require("../../lib/imports/discovery/classifyRole.js");

test("detectContentSignature recognizes Apple TrueType 'true' magic as TTF", () => {
  const bytes = Buffer.from([0x74, 0x72, 0x75, 0x65, 0x00, 0x0c, 0x00, 0x80]);
  assert.equal(detectContentSignature(bytes), "TTF");
});

test("classifyRole discards macOS resource forks and AppleDouble files", () => {
  const sfnt = Buffer.from([0x4f, 0x54, 0x54, 0x4f, 0x00, 0x08]);
  assert.equal(classifyRole({ bytes: sfnt, name: "__MACOSX/Garet/._Garet-Regular.otf" }).role, "junk");
  assert.equal(classifyRole({ bytes: Buffer.from([0x00, 0x05, 0x16, 0x07, 0x00]), name: "font.otf" }).role, "junk");
});
