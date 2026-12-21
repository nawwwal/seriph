import type { FontFamilyDoc } from "../models/catalog.models";
import { canonicalSearchClassification } from "./searchClassification";

const STRICT_SERIF_RE = /\bserif\b/i;
const SANS_RE = /\bsans\b/i;

export interface ScoredMatch {
  index: number;
  family: FontFamilyDoc;
  rawScore: number;
}

export function isStrictSerifQuery(query: string): boolean {
  return STRICT_SERIF_RE.test(query) && !SANS_RE.test(query);
}

export function resolveFamilyClass(family: FontFamilyDoc, filterClass?: string): string {
  if (filterClass) return filterClass;
  if (filterClass === "") return canonicalSearchClassification(family.category) ?? "";
  return (
    canonicalSearchClassification(family.enrichment?.searchClass) ??
    canonicalSearchClassification(family.enrichment?.classification) ??
    canonicalSearchClassification(family.classification) ??
    canonicalSearchClassification(family.category) ??
    ""
  );
}

export function rankScoresTyped(scores: Float64Array, count: number, threshold: number): Int32Array | null {
  const eligible: number[] = [];
  for (let i = 0; i < count; i++) {
    if (scores[i]! > threshold) eligible.push(i);
  }
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => scores[b]! - scores[a]!);
  const ranks = new Int32Array(count);
  for (let r = 0; r < eligible.length; r++) {
    ranks[eligible[r]!] = r + 1;
  }
  return ranks;
}

function compareScored(a: ScoredMatch, b: ScoredMatch): number {
  return b.rawScore - a.rawScore || a.family.name.localeCompare(b.family.name) || a.index - b.index;
}

function siftUpWorst(heap: ScoredMatch[], index: number): void {
  let i = index;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (compareScored(heap[i]!, heap[parent]!) > 0) {
      const tmp = heap[i]!;
      heap[i] = heap[parent]!;
      heap[parent] = tmp;
      i = parent;
    } else {
      break;
    }
  }
}

function siftDownWorst(heap: ScoredMatch[], index: number): void {
  const len = heap.length;
  let i = index;
  while (true) {
    const left = (i << 1) + 1;
    const right = left + 1;
    let worst = i;
    if (left < len && compareScored(heap[left]!, heap[worst]!) > 0) worst = left;
    if (right < len && compareScored(heap[right]!, heap[worst]!) > 0) worst = right;
    if (worst === i) break;
    const tmp = heap[i]!;
    heap[i] = heap[worst]!;
    heap[worst] = tmp;
    i = worst;
  }
}

export function selectTopKMatches(scored: ScoredMatch[], topK: number): ScoredMatch[] {
  if (topK <= 0 || scored.length === 0) return [];
  if (scored.length <= topK) {
    return scored.sort(compareScored);
  }

  const heap: ScoredMatch[] = [];
  for (let i = 0; i < topK; i++) {
    heap.push(scored[i]!);
    siftUpWorst(heap, i);
  }

  for (let i = topK; i < scored.length; i++) {
    const item = scored[i]!;
    const worst = heap[0]!;
    if (item.rawScore < worst.rawScore) continue;
    if (compareScored(item, worst) < 0) {
      heap[0] = item;
      siftDownWorst(heap, 0);
    }
  }

  return heap.sort(compareScored);
}
