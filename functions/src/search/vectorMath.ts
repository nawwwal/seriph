export const MRL_VECTOR_DIMS = 512;

export function quantizeMrlVector(vector: readonly number[] | null | undefined, dims = MRL_VECTOR_DIMS): Int8Array | undefined {
  if (!vector || vector.length === 0) return undefined;
  const len = Math.min(dims, vector.length);
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const v = vector[i]!;
    sumSq += v * v;
  }
  if (!(sumSq > 0) || !Number.isFinite(sumSq)) return undefined;
  const invNorm = 127 / Math.sqrt(sumSq);
  const out = new Int8Array(len);
  for (let i = 0; i < len; i++) {
    const scaled = Math.round(vector[i]! * invNorm);
    out[i] = scaled > 127 ? 127 : scaled < -127 ? -127 : scaled;
  }
  return out;
}

export function cosineInt8(a: Int8Array | undefined, b: Int8Array | undefined): number {
  if (!a || !b) return 0;
  const len = a.length < b.length ? a.length : b.length;
  if (len === 0) return 0;
  let d0 = 0;
  let d1 = 0;
  let d2 = 0;
  let d3 = 0;
  let i = 0;
  const limit = len & ~3;
  for (; i < limit; i += 4) {
    d0 = (d0 + a[i]! * b[i]!) | 0;
    d1 = (d1 + a[i + 1]! * b[i + 1]!) | 0;
    d2 = (d2 + a[i + 2]! * b[i + 2]!) | 0;
    d3 = (d3 + a[i + 3]! * b[i + 3]!) | 0;
  }
  let dot = (d0 + d1 + d2 + d3) | 0;
  for (; i < len; i++) dot = (dot + a[i]! * b[i]!) | 0;
  const cosine = dot / (127 * 127);
  return cosine > 0 ? (cosine > 1 ? 1 : cosine) : 0;
}
