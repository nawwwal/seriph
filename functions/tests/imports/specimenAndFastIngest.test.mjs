import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { selectSpecimenFaces } = require("../../lib/render/specimen.js");
const { writePlannedAssets } = require("../../lib/imports/apply/writePlannedAssets.js");

test("selectSpecimenFaces picks distinct Regular, Bold, and Italic faces", () => {
  const faces = [
    { id: "light", weight: 200, italic: false },
    { id: "reg", weight: 400, italic: false },
    { id: "semi", weight: 600, italic: false },
    { id: "bold", weight: 700, italic: false },
    { id: "bold-it", weight: 700, italic: true },
    { id: "it", weight: 400, italic: true },
  ];
  const picked = selectSpecimenFaces(faces, "reg");
  assert.deepEqual(picked.map((f) => f.id), ["reg", "bold", "it"]);
});

test("writePlannedAssets persists artifacts in parallel and rejects SHA-256 mismatches", async () => {
  const bytes = Buffer.from("dummy-woff2-bytes");
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  let persisted = 0;

  const written = await writePlannedAssets(
    {
      ownerId: "u1",
      familyId: "fam",
      familySlug: "fam",
      assets: [{ assetId: "a1", itemId: "i1", sha256, format: "WOFF2" }],
      claims: [{ ownerId: "u1", batchId: "b1", itemId: "i1", assetId: "a1", sha256, bytes, originalName: "Fam.woff2" }],
    },
    { write: async () => { persisted += 1; } },
  );
  assert.equal(persisted, 1);
  assert.equal(written[0]?.servedBytes.byteLength, bytes.byteLength);
  assert.match(written[0]?.originalPath ?? "", /^d\/u1\/fam\//);
  assert.match(written[0]?.servedPath ?? "", /^s\/u1\/fam\//);

  await assert.rejects(
    () =>
      writePlannedAssets(
        {
          ownerId: "u1",
          familyId: "fam",
          familySlug: "fam",
          assets: [{ assetId: "a1", itemId: "i1", sha256: "0".repeat(64), format: "WOFF2" }],
          claims: [{ ownerId: "u1", batchId: "b1", itemId: "i1", assetId: "a1", sha256: "0".repeat(64), bytes }],
        },
        { write: async () => undefined },
      ),
    /sha256 mismatch/,
  );
});
