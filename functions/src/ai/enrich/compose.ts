import { logger } from "firebase-functions";
import type { FontEnrichment, FontFamilyDoc } from "../../models/catalog.models";
import { RC_KEYS } from "../../config/rcKeys";
import { getConfigBoolean } from "../../config/remoteConfig";
import { parseAnalysis } from "./parse";
import { verifyGeminiFields } from "../jev/verify/fields";
import { labelFamilyWithJev } from "../jev/label";

export type FamilyLabeler = (family: FontFamilyDoc, enrichment: FontEnrichment) => Promise<FontEnrichment>;

export async function composeEnrichment(
  family: FontFamilyDoc,
  text: string | undefined | null,
  labeler: FamilyLabeler = labelFamilyWithJev,
): Promise<FontEnrichment | null> {
  const parsed = parseAnalysis(family, text);
  if (!parsed) return null;
  if (!getConfigBoolean(RC_KEYS.jevEnrichmentEnabled, false)) {
    return verifyGeminiFields(family, parsed);
  }
  const [verified, labeled] = await Promise.all([
    verifyGeminiFields(family, parsed),
    labeler(family, parsed).catch((error) => {
      const message = error instanceof Error ? error.message : String(error);
      logger.warn(`[enrich ${family.slug}] jev labeling failed; keeping Gemini labels`, { message });
      return parsed;
    }),
  ]);
  return {
    ...verified,
    searchClass: labeled.searchClass ?? verified.searchClass,
    moods: labeled.moods,
    useCases: labeled.useCases,
    moodScores: labeled.moodScores,
    useCaseScores: labeled.useCaseScores,
    jevVersion: labeled.jevVersion,
  };
}
