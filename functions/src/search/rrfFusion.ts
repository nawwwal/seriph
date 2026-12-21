import type { FontFamilyDoc } from "../models/catalog.models";
import { rankScoresTyped, selectTopKMatches, type ScoredMatch } from "./rrfRankUtils";
import type { SearchWeights } from "./scoringTypes";
import { toSearchItem } from "./searchItem";
import type { SearchRequest, SearchResultItem } from "./searchTypes";

const RRF_K = 40;
const MIN_SEMANTIC_SCORE = 0.08;

export interface FilteredLaneData {
  families: FontFamilyDoc[];
  familyClasses: string[];
  textScores: Float64Array;
  moodScores: Float64Array;
  useCaseScores: Float64Array;
  imageScores: Float64Array;
  exactScores: Float64Array;
  qualityScores: Float64Array;
}

export function fuseFilteredScores({
  data,
  req,
  topK,
  weights,
  inferredClass,
}: {
  data: FilteredLaneData;
  req: SearchRequest;
  topK: number;
  weights: SearchWeights;
  inferredClass?: string | null;
}): SearchResultItem[] {
  const count = data.families.length;
  if (count === 0 || topK <= 0) return [];

  const textRanks = rankScoresTyped(data.textScores, count, MIN_SEMANTIC_SCORE);
  const moodRanks = rankScoresTyped(data.moodScores, count, MIN_SEMANTIC_SCORE);
  const useCaseRanks = rankScoresTyped(data.useCaseScores, count, MIN_SEMANTIC_SCORE);
  const imageRanks = rankScoresTyped(data.imageScores, count, MIN_SEMANTIC_SCORE);
  const exactRanks = rankScoresTyped(data.exactScores, count, 0);
  const maxPossible =
    (weights.textSemantic + weights.moodSemantic + weights.useCaseSemantic + weights.imageSemantic + weights.exact) /
      (RRF_K + 1) +
    0.16;

  const scored: ScoredMatch[] = [];
  for (let i = 0; i < count; i++) {
    let rrf = 0;
    const tr = textRanks ? textRanks[i]! : 0;
    if (tr > 0) rrf += weights.textSemantic / (RRF_K + tr);
    const mr = moodRanks ? moodRanks[i]! : 0;
    if (mr > 0) rrf += weights.moodSemantic / (RRF_K + mr);
    const ur = useCaseRanks ? useCaseRanks[i]! : 0;
    if (ur > 0) rrf += weights.useCaseSemantic / (RRF_K + ur);
    const ir = imageRanks ? imageRanks[i]! : 0;
    if (ir > 0) rrf += weights.imageSemantic / (RRF_K + ir);
    const er = exactRanks ? exactRanks[i]! : 0;
    if (er > 0) rrf += weights.exact / (RRF_K + er);

    const exact = data.exactScores[i]!;
    if (rrf === 0 && exact === 0) continue;

    const exactAnchor = exact >= 0.85 ? 0.15 * exact : 0.015 * exact;
    let rawScore = rrf + exactAnchor + weights.quality * (data.qualityScores[i]! / (RRF_K + 1));

    if (inferredClass) {
      const famClass = data.familyClasses[i]!;
      if (famClass === inferredClass) rawScore *= 1.15;
      else if (famClass) rawScore *= 0.8;
    }

    scored.push({ index: i, family: data.families[i]!, rawScore });
  }

  return selectTopKMatches(scored, topK).map(({ index, family, rawScore }) =>
    toSearchItem(
      family,
      Math.min(1, rawScore / maxPossible),
      req.debug
        ? {
            textSemantic: data.textScores[index]!,
            moodSemantic: data.moodScores[index]!,
            useCaseSemantic: data.useCaseScores[index]!,
            imageSemantic: data.imageScores[index]!,
            exact: data.exactScores[index]!,
            quality: data.qualityScores[index]!,
          }
        : undefined,
    ),
  );
}
