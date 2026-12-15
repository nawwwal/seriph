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
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i]! * b[i]!;
  const cosine = dot / (127 * 127);
  return cosine > 0 ? (cosine > 1 ? 1 : cosine) : 0;
}
