import type { FontFamilyDoc } from "../models/catalog.models";
import {
  computeFamilyLexicalMetadata,
  exactMatchScorePrepared,
  prepareExactQuery,
  type FamilyLexicalMetadata,
  type PreparedExactQuery,
} from "./lexicalMetadata";
import type { SearchVectorLane } from "./searchDocument";
import { DEFAULT_SEARCH_WEIGHTS, EMPTY_SCORES, clamp01, type SearchCandidate, type SearchScoreBreakdown, type SearchWeights } from "./scoringTypes";

export { DEFAULT_SEARCH_WEIGHTS, computeFamilyLexicalMetadata, exactMatchScorePrepared, prepareExactQuery };
export type { FamilyLexicalMetadata, PreparedExactQuery, SearchCandidate, SearchScoreBreakdown, SearchWeights };

export function semanticScoreFromDistance(distance: unknown): number {
  return typeof distance === "number" ? clamp01(1 - distance) : 0;
}

export function exactMatchScore(rawQuery: string, family: FontFamilyDoc): number {
  const prepared = prepareExactQuery(rawQuery);
  if (!prepared.tokens.length) return 0;
  return exactMatchScorePrepared(prepared, computeFamilyLexicalMetadata(family));
}

export function qualityScore(family: FontFamilyDoc): number {
  const confidence = family.enrichment?.confidence;
  if (typeof confidence === "number") return clamp01(confidence);
  if (family.status === "enriched") return 0.75;
  if (family.status === "ready" || family.status === "enriching") return 0.5;
  return 0.25;
}

function laneScoreKey(lane: SearchVectorLane): "textSemantic" | "moodSemantic" | "useCaseSemantic" | "imageSemantic" {
  if (lane === "mood") return "moodSemantic";
  if (lane === "useCase") return "useCaseSemantic";
  if (lane === "image") return "imageSemantic";
  return "textSemantic";
}

export function mergeSearchCandidate(
  candidates: Map<string, SearchCandidate>,
  family: FontFamilyDoc,
  evidence: { lane?: SearchVectorLane; score?: number; exact?: number; quality?: number }
): SearchCandidate {
  const id = family.id || family.slug;
  const existing = candidates.get(id) ?? { family, scores: { ...EMPTY_SCORES } };
  existing.family = { ...existing.family, ...family };
  if (evidence.lane) {
    const key = laneScoreKey(evidence.lane);
    existing.scores[key] = Math.max(existing.scores[key], clamp01(evidence.score ?? 0));
  }
  if (evidence.exact !== undefined) existing.scores.exact = Math.max(existing.scores.exact, clamp01(evidence.exact));
  if (evidence.quality !== undefined) existing.scores.quality = Math.max(existing.scores.quality, clamp01(evidence.quality));
  candidates.set(id, existing);
  return existing;
}

export function fuseCandidateScore(scores: SearchScoreBreakdown, weights: SearchWeights = DEFAULT_SEARCH_WEIGHTS): number {
  return (
    scores.textSemantic * weights.textSemantic +
    scores.moodSemantic * weights.moodSemantic +
    scores.useCaseSemantic * weights.useCaseSemantic +
    scores.imageSemantic * weights.imageSemantic +
    scores.exact * weights.exact +
    scores.quality * weights.quality
  );
}
