import type { FontFamilyDoc } from "../models/catalog.models";
import { exactMatchScorePrepared, prepareExactQuery } from "./lexicalMetadata";
import { ensureEntryLexicalMetadata, type IndexedFamilyEntry } from "./memoryVectorIndex";
import { fuseFilteredScores } from "./rrfFusion";
import { isStrictSerifQuery, resolveFamilyClass } from "./rrfRankUtils";
import { matchesSearchFilters } from "./searchFilters";
import { qualityScore } from "./scoring";
import { DEFAULT_SEARCH_WEIGHTS, type SearchScoreBreakdown, type SearchWeights } from "./scoringTypes";
import type { SearchRequest, SearchResultItem } from "./searchTypes";
import { cosineInt8, quantizeMrlVector } from "./vectorMath";

export interface RrfScoredCandidate {
  family: FontFamilyDoc;
  scores: SearchScoreBreakdown;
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
  const strictSerif = isStrictSerifQuery(normalizedQuery);
  const kept: RrfScoredCandidate[] = [];
  const familyClasses: string[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const candidate = candidates[i]!;
    if (!matchesSearchFilters(candidate.family, req)) continue;
    const famClass = resolveFamilyClass(candidate.family);
    if (strictSerif && famClass === "Sans Serif") continue;
    kept.push(candidate);
    familyClasses.push(famClass);
  }
  const count = kept.length;
  if (count === 0) return [];

  const families: FontFamilyDoc[] = new Array(count);
  const textScores = new Float64Array(count);
  const moodScores = new Float64Array(count);
  const useCaseScores = new Float64Array(count);
  const imageScores = new Float64Array(count);
  const exactScores = new Float64Array(count);
  const qualityScores = new Float64Array(count);

  for (let i = 0; i < count; i++) {
    const { family, scores } = kept[i]!;
    families[i] = family;
    textScores[i] = scores.textSemantic;
    moodScores[i] = scores.moodSemantic;
    useCaseScores[i] = scores.useCaseSemantic;
    imageScores[i] = scores.imageSemantic;
    exactScores[i] = scores.exact;
    qualityScores[i] = scores.quality;
  }

  return fuseFilteredScores({
    data: { families, familyClasses, textScores, moodScores, useCaseScores, imageScores, exactScores, qualityScores },
    req,
    topK,
    weights,
    inferredClass,
  });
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
  const strictSerif = isStrictSerifQuery(normalizedQuery);
  const keptEntries: IndexedFamilyEntry[] = [];
  const keptMeta = [];
  const familyClasses: string[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const meta = ensureEntryLexicalMetadata(entry);
    if (!matchesSearchFilters(entry.family, req, meta.filterClass)) continue;
    const famClass = resolveFamilyClass(entry.family, meta.filterClass);
    if (strictSerif && famClass === "Sans Serif") continue;
    keptEntries.push(entry);
    keptMeta.push(meta);
    familyClasses.push(famClass);
  }

  const count = keptEntries.length;
  if (count === 0 || topK <= 0) return [];

  const quantizedQuery = similarTarget ? undefined : quantizeMrlVector(queryVector);
  const qImage = similarTarget ? (similarTarget.imageVec ?? similarTarget.textVec) : quantizedQuery;
  const qText = similarTarget ? (similarTarget.textVec ?? similarTarget.imageVec) : quantizedQuery;
  const scoreMoodAndUseCase = Boolean(qText && !req.similarTo);
  const preparedQuery = normalizedQuery && !req.similarTo ? prepareExactQuery(normalizedQuery) : null;

  const families: FontFamilyDoc[] = new Array(count);
  const textScores = new Float64Array(count);
  const moodScores = new Float64Array(count);
  const useCaseScores = new Float64Array(count);
  const imageScores = new Float64Array(count);
  const exactScores = new Float64Array(count);
  const qualityScores = new Float64Array(count);

  for (let i = 0; i < count; i++) {
    const entry = keptEntries[i]!;
    families[i] = entry.family;
    textScores[i] = cosineInt8(qText, entry.textVec);
    if (scoreMoodAndUseCase) {
      moodScores[i] = cosineInt8(qText, entry.moodVec);
      useCaseScores[i] = cosineInt8(qText, entry.useCaseVec);
    }
    imageScores[i] = cosineInt8(qImage, entry.imageVec);
    if (preparedQuery) {
      exactScores[i] = exactMatchScorePrepared(preparedQuery, keptMeta[i]!);
    }
    qualityScores[i] = qualityScore(entry.family);
  }

  return fuseFilteredScores({
    data: { families, familyClasses, textScores, moodScores, useCaseScores, imageScores, exactScores, qualityScores },
    req,
    topK,
    weights,
    inferredClass,
  });
}
