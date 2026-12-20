import http from "node:http";
import { Readable } from "node:stream";

export function createServingTestHarness({ families, shares, files, tokens }) {
  const shareMap = new Map(Object.entries(shares));
  const familyMap = new Map(Object.entries(families));

  function makeQuery(col, filters) {
    return {
      where: (field, op, value) => makeQuery(col, [...filters, { field, op, value }]),
      select: () => makeQuery(col, filters),
      limit: (n) => ({
        async get() {
          const matched = [...col.entries()]
            .filter(([, data]) =>
              filters.every((f) => (f.op === "in" ? f.value.includes(data[f.field]) : data[f.field] === f.value)),
            )
            .slice(0, n);
          return { docs: matched.map(([id, data]) => ({ id, data: () => ({ ...data }) })) };
        },
      }),
      async get() {
        const matched = [...col.entries()].filter(([, data]) =>
          filters.every((f) => (f.op === "in" ? f.value.includes(data[f.field]) : data[f.field] === f.value)),
        );
        return { docs: matched.map(([id, data]) => ({ id, data: () => ({ ...data }) })) };
      },
    };
  }

  const db = {
    collection(name) {
      const store = name === "fontShares" ? shareMap : familyMap;
      return {
        where: (field, op, value) => makeQuery(store, [{ field, op, value }]),
        doc: (id) => ({
          id,
          async get() {
            const raw = store.get(id);
            return { id, exists: Boolean(raw), data: () => (raw ? { ...raw } : undefined) };
          },
        }),
      };
    },
    async getAll(...args) {
      const last = args[args.length - 1];
      const refs = last && typeof last === "object" && !("id" in last) ? args.slice(0, -1) : args;
      return refs.map((ref) => {
        const raw = familyMap.get(ref.id);
        return { id: ref.id, exists: Boolean(raw), data: () => (raw ? { ...raw } : undefined) };
      });
    },
  };

  const auth = {
    async verifyIdToken(idToken) {
      const uid = tokens[idToken];
      if (!uid) throw new Error("invalid token");
      return { uid };
    },
  };

  const bucket = {
    file(storagePath) {
      const payload = files[storagePath];
      return {
        exists: async () => [Boolean(payload)],
        createReadStream: () => Readable.from(payload ? [Buffer.from(payload)] : []),
      };
    },
  };

  return { db, auth, bucket, shareMap, familyMap };
}

export async function startHandlerServer(css2Handler, serveFontHandler, deps) {
  const server = http.createServer((req, res) => {
    const urlObj = new URL(req.url || "/", "http://127.0.0.1");
    const expressReq = Object.assign(req, { path: urlObj.pathname });
    const expressRes = Object.assign(res, {
      set(key, val) {
        res.setHeader(key, val);
        return this;
      },
      status(code) {
        res.statusCode = code;
        return this;
      },
      send(body) {
        res.end(body);
        return this;
      },
      json(body) {
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify(body));
        return this;
      },
    });
    const run = urlObj.pathname === "/css2"
      ? css2Handler(expressReq, expressRes, deps)
      : serveFontHandler(expressReq, expressRes, deps);
    Promise.resolve(run).catch((err) => {
      res.statusCode = 500;
      res.end(String(err));
    });
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  return { server, port };
}

export function httpGet(port, path, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: "127.0.0.1", port, path, method: "GET", headers }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", () => {
        resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString("utf8") });
      });
    });
    req.on("error", reject);
    req.end();
  });
}
