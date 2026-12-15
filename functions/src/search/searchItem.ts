import { taxonomyMoods, taxonomyUseCases } from "../ai/taxonomies";
import type { FontFamilyDoc } from "../models/catalog.models";
import { canonicalSearchClassification } from "./searchClassification";
import type { SearchResultItem } from "./searchTypes";

export function toSearchItem(
  family: FontFamilyDoc,
  score?: number,
  scoreBreakdown?: SearchResultItem["scoreBreakdown"],
): SearchResultItem {
  const cover = family.faces?.find((face) => face.id === family.coverFaceId) || family.faces?.[0];
  return {
    id: family.id,
    slug: family.slug,
    name: family.name,
    category: family.category,
    classification:
      canonicalSearchClassification(family.enrichment?.searchClass) ??
      canonicalSearchClassification(family.enrichment?.classification) ??
      canonicalSearchClassification(family.classification) ??
      family.classification,
    summary: family.enrichment?.summary,
    moods: taxonomyMoods(family.enrichment?.moods),
    useCases: taxonomyUseCases(family.enrichment?.useCases),
    coverUrl: family.coverFace?.cdnUrl ?? cover?.woff2?.url,
    styleCount: family.styleCount ?? family.faces?.length ?? 0,
    isVariable: family.isVariable ?? family.faces?.some((face) => face.isVariable) ?? false,
    updatedAt: typeof family.updatedAt === "string" ? family.updatedAt : "",
    score,
    ...(scoreBreakdown ? { scoreBreakdown } : {}),
  };
}
