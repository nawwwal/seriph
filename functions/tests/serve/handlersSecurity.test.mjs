import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServingTestHarness, startHandlerServer, httpGet } from "./handlersTestHarness.mjs";

const require = createRequire(import.meta.url);
const { css2Handler, serveFontHandler } = require("../../lib/serve/handlers.js");

function seedFixture() {
  const shareTokA = "tok_tenant_a_shared_1234567890";
  const shareTokB = "tok_tenant_b_shared_0987654321";
  const families = {
    "victim-uid__private-canary-font": {
      id: "victim-uid__private-canary-font",
      ownerId: "victim-uid",
      slug: "private-canary-font",
      name: "Private Canary Font",
      status: "ready",
      share: { enabled: false },
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/victim-uid/private-canary-font/v1/canary.woff2", url: "https://seriph.web.app/s/victim-uid/private-canary-font/v1/canary.woff2" },
        original: { storagePath: "d/victim-uid/private-canary-font/v1/canary.otf", url: "https://seriph.web.app/d/victim-uid/private-canary-font/v1/canary.otf" },
      }],
    },
    "tenant-a__shared-slug": {
      id: "tenant-a__shared-slug",
      ownerId: "tenant-a",
      slug: "shared-slug",
      name: "Tenant A Shared",
      status: "ready",
      share: { enabled: true, token: shareTokA },
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/tenant-a/shared-slug/v1/a.woff2", url: "https://seriph.web.app/s/tenant-a/shared-slug/v1/a.woff2" },
        original: { storagePath: "d/tenant-a/shared-slug/v1/a.otf", url: "https://seriph.web.app/d/tenant-a/shared-slug/v1/a.otf" },
      }],
    },
    "tenant-b__shared-slug": {
      id: "tenant-b__shared-slug",
      ownerId: "tenant-b",
      slug: "shared-slug",
      name: "Tenant B Shared",
      status: "ready",
      share: { enabled: true, token: shareTokB },
      faces: [{
        id: "reg", weight: 400, italic: false, isVariable: false,
        woff2: { storagePath: "s/tenant-b/shared-slug/v1/b.woff2", url: "https://seriph.web.app/s/tenant-b/shared-slug/v1/b.woff2" },
        original: { storagePath: "d/tenant-b/shared-slug/v1/b.otf", url: "https://seriph.web.app/d/tenant-b/shared-slug/v1/b.otf" },
      }],
    },
  };
  const shares = {
    [shareTokA]: { token: shareTokA, ownerId: "tenant-a", familyId: "tenant-a__shared-slug", slug: "shared-slug", enabled: true },
    [shareTokB]: { token: shareTokB, ownerId: "tenant-b", familyId: "tenant-b__shared-slug", slug: "shared-slug", enabled: true },
  };
  const files = {
    "s/victim-uid/private-canary-font/v1/canary.woff2": "VICTIM-WOFF2-BYTES",
    "d/victim-uid/private-canary-font/v1/canary.otf": "VICTIM-OTF-BYTES",
    "s/private-canary-font/v1/canary.woff2": "LEGACY-WOFF2-BYTES",
    "d/private-canary-font/v1/canary.otf": "LEGACY-OTF-BYTES",
    "s/tenant-a/shared-slug/v1/a.woff2": "TENANT-A-WOFF2",
    "d/tenant-a/shared-slug/v1/a.otf": "TENANT-A-OTF",
    "s/tenant-b/shared-slug/v1/b.woff2": "TENANT-B-WOFF2",
  };
  const tokens = { "id-victim": "victim-uid", "id-a": "tenant-a", "id-b": "tenant-b" };
  return { shareTokA, shareTokB, harness: createServingTestHarness({ families, shares, files, tokens }) };
}

test("unauthenticated requests to /css2, /s/**, and /d/** are rejected and leak no metadata or bytes", async (t) => {
  const { harness } = seedFixture();
  const { server, port } = await startHandlerServer(css2Handler, serveFontHandler, harness);
  t.after(() => server.close());

  const cssResp = await httpGet(port, "/css2?family=private-canary-font");
  const servedResp = await httpGet(port, "/s/private-canary-font/v1/canary.woff2");
  const downloadResp = await httpGet(port, "/d/private-canary-font/v1/canary.otf");
  const shadowResp = await httpGet(port, "/css2?family=shared-slug");

  assert.ok([401, 404].includes(cssResp.status));
  assert.equal(cssResp.body.includes("@font-face"), false);
  assert.ok([401, 403].includes(servedResp.status));
  assert.equal(servedResp.body.includes("WOFF2-BYTES"), false);
  assert.ok([401, 403].includes(downloadResp.status));
  assert.equal(downloadResp.body.includes("OTF-BYTES"), false);
  assert.equal(downloadResp.headers["access-control-allow-origin"], undefined);
  assert.ok([401, 404].includes(shadowResp.status));
  assert.equal(shadowResp.body.includes("@font-face"), false);
});

test("tenant-scoped auth and opt-in share tokens isolate tenants, hide ownerId, and enforce immediate revocation", async (t) => {
  const { shareTokA, shareTokB, harness } = seedFixture();
  const { server, port } = await startHandlerServer(css2Handler, serveFontHandler, harness);
  t.after(() => server.close());

  const cssA = await httpGet(port, `/css2?family=shared-slug&token=${shareTokA}`);
  const cssB = await httpGet(port, `/css2?family=shared-slug&token=${shareTokB}`);
  assert.equal(cssA.status, 200);
  assert.match(cssA.body, /Tenant A Shared/);
  assert.equal(cssA.body.includes("tenant-a"), false, "public share CSS must not expose raw ownerId");
  assert.match(cssA.body, new RegExp(`/s/shared-slug/v1/a\\.woff2\\?token=${shareTokA}`));
  assert.equal(cssB.status, 200);
  assert.match(cssB.body, /Tenant B Shared/);
  assert.equal(cssB.body.includes("tenant-b"), false);

  const woffA = await httpGet(port, `/s/shared-slug/v1/a.woff2?token=${shareTokA}`);
  assert.equal(woffA.status, 200);
  assert.equal(woffA.body, "TENANT-A-WOFF2");

  const crossFamily = await httpGet(port, `/css2?family=private-canary-font&token=${shareTokA}`);
  assert.equal(crossFamily.status, 404);
  const dlWithShareTok = await httpGet(port, `/d/tenant-a/shared-slug/v1/a.otf?token=${shareTokA}`);
  assert.equal(dlWithShareTok.status, 401);

  const authCss = await httpGet(port, "/css2?family=private-canary-font", { Authorization: "Bearer id-victim" });
  assert.equal(authCss.status, 200);
  assert.equal(authCss.headers["cache-control"], "private, no-store");
  assert.match(authCss.body, /Private Canary Font/);

  const ownerDl = await httpGet(port, "/d/victim-uid/private-canary-font/v1/canary.otf", { Authorization: "Bearer id-victim" });
  assert.equal(ownerDl.status, 200);
  assert.equal(ownerDl.body, "VICTIM-OTF-BYTES");
  assert.equal(ownerDl.headers["cache-control"], "private, no-store");
  assert.equal(ownerDl.headers["access-control-allow-origin"], undefined);

  const otherTenantDl = await httpGet(port, "/d/victim-uid/private-canary-font/v1/canary.otf", { Authorization: "Bearer id-a" });
  assert.equal(otherTenantDl.status, 403);

  harness.shareMap.set(shareTokA, { ...harness.shareMap.get(shareTokA), enabled: false });
  const revokedCss = await httpGet(port, `/css2?family=shared-slug&token=${shareTokA}`);
  const revokedWoff = await httpGet(port, `/s/shared-slug/v1/a.woff2?token=${shareTokA}`);
  assert.equal(revokedCss.status, 404);
  assert.equal(revokedWoff.status, 403);
});
