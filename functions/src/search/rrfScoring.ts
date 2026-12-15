import type { FontFamilyDoc } from "../models/catalog.models";
import { canonicalSearchClassification } from "./searchClassification";
import { matchesSearchFilters } from "./searchFilters";
import { exactMatchScore, qualityScore } from "./scoring";
import { DEFAULT_SEARCH_WEIGHTS, type SearchScoreBreakdown, type SearchWeights } from "./scoringTypes";
import { toSearchItem } from "./searchItem";
import type { IndexedFamilyEntry } from "./memoryVectorIndex";
import type { SearchRequest, SearchResultItem } from "./searchTypes";
import { cosineInt8, quantizeMrlVector } from "./vectorMath";

const RRF_K = 40;
const MIN_SEMANTIC_SCORE = 0.08;

export interface RrfScoredCandidate {
  family: FontFamilyDoc;
  scores: SearchScoreBreakdown;
}

function isStrictSerifQuery(query: string): boolean {
  return /\bserif\b/i.test(query) && !/\bsans\b/i.test(query);
}

function familyClassification(family: FontFamilyDoc): string {
  return (
    canonicalSearchClassification(family.enrichment?.searchClass) ??
    canonicalSearchClassification(family.enrichment?.classification) ??
    canonicalSearchClassification(family.classification) ??
    canonicalSearchClassification(family.category) ??
    ""
  );
}

function rankIndices(candidates: readonly RrfScoredCandidate[], pick: (c: RrfScoredCandidate) => number, threshold: number): Map<number, number> {
  const eligible = candidates
    .map((candidate, index) => ({ index, val: pick(candidate) }))
    .filter((item) => item.val > threshold)
    .sort((a, b) => b.val - a.val);
  const ranks = new Map<number, number>();
  eligible.forEach((item, rank) => ranks.set(item.index, rank + 1));
  return ranks;
}

export function fuseRankingsWithRrf({
  candidates,
  normalizedQuery,
  req,
  topK,
  weights = DEFAULT_SEARCH_WEIGHTS,
  inferredClass,
}: {
  candidates: readonly RrfScoredCandidate[];
  normalizedQuery: string;
  req: SearchRequest;
  topK: number;
  weights?: SearchWeights;
  inferredClass?: string | null;
}): SearchResultItem[] {
  const filtered = candidates.filter(({ family }) => matchesSearchFilters(family, req));
  if (filtered.length === 0) return [];

  const textRanks = rankIndices(filtered, (c) => c.scores.textSemantic, MIN_SEMANTIC_SCORE);
  const moodRanks = rankIndices(filtered, (c) => c.scores.moodSemantic, MIN_SEMANTIC_SCORE);
  const useCaseRanks = rankIndices(filtered, (c) => c.scores.useCaseSemantic, MIN_SEMANTIC_SCORE);
  const imageRanks = rankIndices(filtered, (c) => c.scores.imageSemantic, MIN_SEMANTIC_SCORE);
  const exactRanks = rankIndices(filtered, (c) => c.scores.exact, 0);
  const strictSerif = isStrictSerifQuery(normalizedQuery);
  const maxPossible = (weights.textSemantic + weights.moodSemantic + weights.useCaseSemantic + weights.imageSemantic + weights.exact) / (RRF_K + 1) + 0.16;

  const scored: Array<{ family: FontFamilyDoc; rawScore: number; scores: SearchScoreBreakdown }> = [];
  for (let i = 0; i < filtered.length; i++) {
    const { family, scores } = filtered[i]!;
    const famClass = familyClassification(family);
    if (strictSerif && famClass === "Sans Serif") continue;

    let rrf = 0;
    const tr = textRanks.get(i);
    if (tr !== undefined) rrf += weights.textSemantic / (RRF_K + tr);
    const mr = moodRanks.get(i);
    if (mr !== undefined) rrf += weights.moodSemantic / (RRF_K + mr);
    const ur = useCaseRanks.get(i);
    if (ur !== undefined) rrf += weights.useCaseSemantic / (RRF_K + ur);
    const ir = imageRanks.get(i);
    if (ir !== undefined) rrf += weights.imageSemantic / (RRF_K + ir);
    const er = exactRanks.get(i);
    if (er !== undefined) rrf += weights.exact / (RRF_K + er);

    if (rrf === 0 && scores.exact === 0) continue;

    const exactAnchor = scores.exact >= 0.85 ? 0.15 * scores.exact : 0.015 * scores.exact;
    let rawScore = rrf + exactAnchor + weights.quality * (scores.quality / (RRF_K + 1));

    if (inferredClass) {
      if (famClass === inferredClass) rawScore *= 1.15;
      else if (famClass) rawScore *= 0.8;
    }

    scored.push({ family, rawScore, scores });
  }

  return scored
    .sort((a, b) => b.rawScore - a.rawScore || a.family.name.localeCompare(b.family.name))
    .slice(0, topK)
    .map(({ family, rawScore, scores }) =>
      toSearchItem(family, Math.min(1, rawScore / maxPossible), req.debug ? scores : undefined),
    );
}

export function rankMemoryCatalog({
  entries,
  normalizedQuery,
  queryVector,
  req,
  topK,
  weights = DEFAULT_SEARCH_WEIGHTS,
  inferredClass,
}: {
  entries: readonly IndexedFamilyEntry[];
  normalizedQuery: string;
  queryVector: readonly number[] | null;
  req: SearchRequest;
  topK: number;
  weights?: SearchWeights;
  inferredClass?: string | null;
}): SearchResultItem[] {
  const similarTarget = req.similarTo
    ? entries.find((entry) => entry.id === req.similarTo || entry.family.slug === req.similarTo)
    : undefined;
  const qImage = similarTarget ? (similarTarget.imageVec ?? similarTarget.textVec) : quantizeMrlVector(queryVector);
  const qText = similarTarget ? (similarTarget.textVec ?? similarTarget.imageVec) : quantizeMrlVector(queryVector);

  const candidates: RrfScoredCandidate[] = entries.map((entry) => ({
    family: entry.family,
    scores: {
      textSemantic: cosineInt8(qText, entry.textVec),
      moodSemantic: qText && !req.similarTo ? cosineInt8(qText, entry.moodVec) : 0,
      useCaseSemantic: qText && !req.similarTo ? cosineInt8(qText, entry.useCaseVec) : 0,
      imageSemantic: cosineInt8(qImage, entry.imageVec),
      exact: normalizedQuery && !req.similarTo ? exactMatchScore(normalizedQuery, entry.family) : 0,
      quality: qualityScore(entry.family),
    },
  }));

  return fuseRankingsWithRrf({ candidates, normalizedQuery, req, topK, weights, inferredClass });
}
