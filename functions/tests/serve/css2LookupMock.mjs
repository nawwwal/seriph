export const EXPECTED_FIELDS = [
  "slug",
  "name",
  "faces",
  "status",
  "hidden",
  "mergedInto",
  "aliasOf",
  "ownerId",
  "share",
];

function projectData(data, fields) {
  if (!fields) return { ...data };
  const out = {};
  for (const field of fields) {
    if (field in data) out[field] = data[field];
  }
  return out;
}

function byteSize(value) {
  return Buffer.byteLength(JSON.stringify(value), "utf8");
}

export function makeHeavyFamily(slug, overrides = {}) {
  const ownerId = overrides.ownerId ?? "u1";
  const vec = Array.from({ length: 2048 }, (_, i) => Number(((i % 100) * 0.01).toFixed(2)));
  return {
    id: `${ownerId}__${slug}`,
    data: {
      slug,
      ownerId,
      name: `Family ${slug}`,
      status: "ready",
      faces: [{ id: "reg", weight: 400, italic: false, isVariable: false, woff2: { url: `https://cdn/s/${ownerId}/${slug}/v1/${slug}.woff2` } }],
      text_vec: vec,
      mood_vec: vec.slice(0, 512),
      enrichment: { summary: "Unused enrichment payload for CSS2" },
      ...overrides,
    },
  };
}

export function createMockFirestore(docs) {
  const byId = new Map(docs.map((d) => [d.id, d.data]));
  const stats = {
    queryCalls: [],
    getAllCalls: [],
    directDocCalls: [],
    get roundTrips() {
      return this.queryCalls.length + this.getAllCalls.length + this.directDocCalls.length;
    },
    get bytesTransferred() {
      return (
        this.queryCalls.reduce((s, c) => s + c.bytes, 0) +
        this.getAllCalls.reduce((s, c) => s + c.bytes, 0) +
        this.directDocCalls.reduce((s, c) => s + c.bytes, 0)
      );
    },
  };

  function makeQuery(filters, select = null, limitCount = null) {
    return {
      where: (field, op, value) => makeQuery([...filters, { field, op, value }], select, limitCount),
      select: (...fields) => makeQuery(filters, fields, limitCount),
      limit: (n) => makeQuery(filters, select, n),
      async get() {
        for (const f of filters) {
          if (f.op === "in" && (!Array.isArray(f.value) || f.value.length === 0 || f.value.length > 30)) {
            throw new Error(`Invalid Firestore 'in' filter length: ${Array.isArray(f.value) ? f.value.length : -1}`);
          }
        }
        let matched = docs.filter((d) =>
          filters.every((f) => (f.op === "in" ? f.value.includes(d.data[f.field]) : d.data[f.field] === f.value)),
        );
        if (limitCount !== null) matched = matched.slice(0, limitCount);
        const projected = matched.map((d) => ({ id: d.id, data: projectData(d.data, select) }));
        const slugFilter = filters.find((f) => f.field === "slug");
        stats.queryCalls.push({ filters, value: slugFilter?.value, select, limit: limitCount, returnedCount: projected.length, bytes: byteSize(projected) });
        return { docs: projected.map((p) => ({ id: p.id, data: () => p.data })) };
      },
    };
  }

  const db = {
    collection: () => ({
      where: (field, op, value) => makeQuery([{ field, op, value }]),
      doc: (id) => ({
        id,
        async get() {
          const raw = byId.get(id);
          const payload = raw ? { ...raw } : null;
          stats.directDocCalls.push({ id, exists: Boolean(raw), bytes: payload ? byteSize(payload) : 0 });
          return { id, exists: Boolean(raw), data: () => payload ?? undefined };
        },
      }),
    }),
    async getAll(...args) {
      const last = args[args.length - 1];
      const hasOptions = last && typeof last === "object" && !("id" in last);
      const options = hasOptions ? last : undefined;
      const refs = hasOptions ? args.slice(0, -1) : args;
      const snaps = refs.map((ref) => {
        const raw = byId.get(ref.id);
        const payload = raw ? projectData(raw, options?.fieldMask) : null;
        return { id: ref.id, exists: Boolean(raw), payload, data: () => payload ?? undefined };
      });
      const bytes = byteSize(snaps.filter((s) => s.exists).map((s) => s.payload));
      stats.getAllCalls.push({ ids: refs.map((r) => r.id), fieldMask: options?.fieldMask, returnedCount: snaps.filter((s) => s.exists).length, bytes });
      return snaps;
    },
  };
  return { db, stats };
}

export async function loadCssFamiliesSequentialBaseline(db, slugs, ownerId = "u1") {
  const findOne = async (slug) => {
    const snap = await db.collection("fontfamilies").where("ownerId", "==", ownerId).where("slug", "==", slug).limit(10).get();
    const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id, slug: d.data().slug ?? d.id }));
    const visible = docs.find((d) => d.hidden !== true && d.status !== "merged" && !d.mergedInto && !d.aliasOf);
    return visible ?? docs[0] ?? null;
  };
  const bySlug = new Map();
  const aliases = [];
  for (const slug of slugs) {
    const family = await findOne(slug);
    if (!family) continue;
    const targetSlug = family.mergedInto ?? family.aliasOf;
    if (targetSlug) aliases.push({ sourceSlug: slug, targetSlug });
    else if (family.status !== "merged" && family.hidden !== true) bySlug.set(slug, family);
  }
  for (const alias of aliases) {
    const visited = new Set();
    let targetSlug = alias.targetSlug;
    let resolved;
    for (let depth = 0; targetSlug && depth < 6 && !visited.has(targetSlug); depth += 1) {
      visited.add(targetSlug);
      const next = bySlug.get(targetSlug) ?? (await findOne(targetSlug));
      if (!next) break;
      const hop = next.mergedInto ?? next.aliasOf;
      if (hop) { targetSlug = hop; continue; }
      if (next.status !== "merged" && next.hidden !== true) resolved = next;
      break;
    }
    if (resolved) bySlug.set(alias.sourceSlug, resolved);
  }
  return bySlug;
}
