import type { QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { FontFamilyDoc } from "../models/catalog.models";
import { fuseRankingsWithRrf } from "./rrfScoring";
import { exactMatchScore, mergeSearchCandidate, qualityScore, semanticScoreFromDistance } from "./scoring";
import type { SearchVectorLane } from "./searchDocumentTypes";
import { toSearchItem } from "./searchItem";
import type { SearchWeights } from "./scoringTypes";
import type { SearchRequest, SearchResultItem } from "./searchTypes";

export { toSearchItem };

export function rankSearchDocs({
  vectorDocsByLane,
  exactDocs,
  normalizedQuery,
  req,
  topK,
  weights,
  inferredClass,
}: {
  vectorDocsByLane: Array<{ lane: SearchVectorLane; docs: QueryDocumentSnapshot[] }>;
  exactDocs: QueryDocumentSnapshot[];
  normalizedQuery: string;
  req: SearchRequest;
  topK: number;
  weights?: SearchWeights;
  inferredClass?: string | null;
}): SearchResultItem[] {
  const candidates = new Map<string, ReturnType<typeof mergeSearchCandidate>>();

  for (const { lane, docs } of vectorDocsByLane) {
    for (const doc of docs) {
      mergeSearchCandidate(candidates, { ...doc.data(), id: doc.id } as FontFamilyDoc, {
        lane,
        score: semanticScoreFromDistance(doc.get("_distance")),
      });
    }
  }

  for (const doc of exactDocs) {
    const family = { ...doc.data(), id: doc.id } as FontFamilyDoc;
    mergeSearchCandidate(candidates, family, { exact: exactMatchScore(normalizedQuery, family) });
  }

  const enriched = [...candidates.values()].map((candidate) => ({
    family: candidate.family,
    scores: {
      ...candidate.scores,
      exact: Math.max(candidate.scores.exact, exactMatchScore(normalizedQuery, candidate.family)),
      quality: qualityScore(candidate.family),
    },
  }));

  return fuseRankingsWithRrf({
    candidates: enriched,
    normalizedQuery,
    req,
    topK,
    weights,
    inferredClass,
  });
}
