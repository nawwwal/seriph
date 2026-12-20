import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServingTestHarness, startHandlerServer, httpGet } from "./handlersTestHarness.mjs";

const require = createRequire(import.meta.url);
const { css2Handler, serveFontHandler } = require("../../lib/serve/handlers.js");

test("legacy 3-segment merged-family paths resolve owned alias hops and block cross-tenant or cyclic aliases", async (t) => {
  const families = {
    "owner-1__old-alias-a": {
      id: "owner-1__old-alias-a", ownerId: "owner-1", slug: "old-alias-a",
      status: "merged", hidden: true, mergedInto: "old-alias-b", faces: [],
    },
    "owner-1__old-alias-b": {
      id: "owner-1__old-alias-b", ownerId: "owner-1", slug: "old-alias-b",
      status: "merged", hidden: true, aliasOf: "canonical-merged", faces: [],
    },
    "owner-1__canonical-merged": {
      id: "owner-1__canonical-merged", ownerId: "owner-1", slug: "canonical-merged",
      name: "Canonical Merged", status: "ready", share: { enabled: false },
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/old-alias-a/v1/legacy.woff2" },
        original: { storagePath: "d/old-alias-a/v1/legacy.otf" },
      }],
    },
    "owner-1__cross-alias": {
      id: "owner-1__cross-alias", ownerId: "owner-1", slug: "cross-alias",
      status: "merged", hidden: true, mergedInto: "owner-2__secret-family", faces: [],
    },
    "owner-2__secret-family": {
      id: "owner-2__secret-family", ownerId: "owner-2", slug: "secret-family",
      name: "Secret", status: "ready",
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/cross-alias/v1/secret.woff2" },
      }],
    },
    "owner-1__cyc-a": {
      id: "owner-1__cyc-a", ownerId: "owner-1", slug: "cyc-a",
      status: "merged", hidden: true, aliasOf: "cyc-b", faces: [],
    },
    "owner-1__cyc-b": {
      id: "owner-1__cyc-b", ownerId: "owner-1", slug: "cyc-b",
      status: "merged", hidden: true, mergedInto: "cyc-a", faces: [],
    },
  };
  const files = {
    "s/old-alias-a/v1/legacy.woff2": "LEGACY-MERGED-WOFF2",
    "d/old-alias-a/v1/legacy.otf": "LEGACY-MERGED-OTF",
    "s/cross-alias/v1/secret.woff2": "OTHER-TENANT-BYTES",
  };
  const tokens = { "tok-owner-1": "owner-1", "tok-owner-2": "owner-2" };
  const harness = createServingTestHarness({ families, shares: {}, files, tokens });
  const { server, port } = await startHandlerServer(css2Handler, serveFontHandler, harness);
  t.after(() => server.close());

  const okWoff = await httpGet(port, "/s/old-alias-a/v1/legacy.woff2", { Authorization: "Bearer tok-owner-1" });
  assert.equal(okWoff.status, 200);
  assert.equal(okWoff.body, "LEGACY-MERGED-WOFF2");

  const okDl = await httpGet(port, "/d/old-alias-a/v1/legacy.otf", { Authorization: "Bearer tok-owner-1" });
  assert.equal(okDl.status, 200);
  assert.equal(okDl.body, "LEGACY-MERGED-OTF");

  assert.equal((await httpGet(port, "/s/old-alias-a/v1/legacy.woff2", { Authorization: "Bearer tok-owner-2" })).status, 403);
  assert.equal((await httpGet(port, "/s/cross-alias/v1/secret.woff2", { Authorization: "Bearer tok-owner-1" })).status, 403);
  assert.equal((await httpGet(port, "/s/cyc-a/v1/x.woff2", { Authorization: "Bearer tok-owner-1" })).status, 403);
});

test("css2 rejects stale rotated share token even if fontShares doc remains enabled", async (t) => {
  const oldToken = "tok_tenant_a_old_1234567890";
  const rotatedToken = "tok_tenant_a_rotated_9999999999";
  const families = {
    "tenant-a__shared-slug": {
      id: "tenant-a__shared-slug", ownerId: "tenant-a", slug: "shared-slug",
      name: "Tenant A Shared", status: "ready", share: { enabled: true, token: rotatedToken },
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/tenant-a/shared-slug/v1/a.woff2", url: "https://seriph.web.app/s/tenant-a/shared-slug/v1/a.woff2" },
      }],
    },
  };
  const shares = {
    [oldToken]: { token: oldToken, ownerId: "tenant-a", familyId: "tenant-a__shared-slug", slug: "shared-slug", enabled: true },
    [rotatedToken]: { token: rotatedToken, ownerId: "tenant-a", familyId: "tenant-a__shared-slug", slug: "shared-slug", enabled: true },
  };
  const harness = createServingTestHarness({ families, shares, files: {}, tokens: {} });
  const { server, port } = await startHandlerServer(css2Handler, serveFontHandler, harness);
  t.after(() => server.close());

  const staleResp = await httpGet(port, `/css2?family=shared-slug&token=${oldToken}`);
  assert.equal(staleResp.status, 404);
  assert.equal(staleResp.body.includes("@font-face"), false);

  const freshResp = await httpGet(port, `/css2?family=shared-slug&token=${rotatedToken}`);
  assert.equal(freshResp.status, 200);
  assert.match(freshResp.body, /Tenant A Shared/);
});
