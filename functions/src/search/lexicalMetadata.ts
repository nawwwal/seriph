import type { FontFamilyDoc } from "../models/catalog.models";
import { canonicalSearchClassification } from "./searchClassification";
import { normalizeSearchText, tokenizeSearchText } from "./searchDocument";
import { clamp01 } from "./scoringTypes";

const SANS_WORD_RE = /\bsans\b/;

export interface FamilyLexicalMetadata {
  normalizedName: string;
  tokenSet: ReadonlySet<string>;
  hasSansToken: boolean;
  canonicalClass: string | null;
  normalizedClass: string;
  filterClass: string;
}

export interface PreparedExactQuery {
  query: string;
  tokens: string[];
  canonicalClass: string | null;
  isBareSerif: boolean;
  wordBoundaryRegex: RegExp | null;
  classRegexCache: Map<string, boolean>;
}

export function computeFamilyLexicalMetadata(family: FontFamilyDoc): FamilyLexicalMetadata {
  const tokenSet = new Set(
    family.searchTokens ??
      tokenizeSearchText([
        family.name,
        family.slug,
        family.fileBase,
        family.category,
        family.classification,
        family.enrichment?.classification,
        ...(family.enrichment?.moods ?? []),
        ...(family.enrichment?.useCases ?? []),
      ]),
  );
  const canonicalClass = canonicalSearchClassification(
    family.enrichment?.classification ?? family.classification ?? family.category,
  );
  const filterClass =
    canonicalSearchClassification(family.enrichment?.searchClass) ??
    canonicalSearchClassification(family.enrichment?.classification) ??
    canonicalSearchClassification(family.classification) ??
    "";
  return {
    normalizedName: normalizeSearchText(family.name),
    tokenSet,
    hasSansToken: tokenSet.has("sans"),
    canonicalClass,
    normalizedClass: normalizeSearchText(family.enrichment?.classification ?? family.classification ?? ""),
    filterClass,
  };
}

export function prepareExactQuery(rawQuery: string): PreparedExactQuery {
  const query = normalizeSearchText(rawQuery);
  const tokens = tokenizeSearchText([query]);
  const canonicalClass = canonicalSearchClassification(query);
  const escaped = query ? query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") : "";
  return {
    query,
    tokens,
    canonicalClass,
    isBareSerif: query === "serif",
    wordBoundaryRegex: escaped ? new RegExp(`\\b${escaped}\\b`) : null,
    classRegexCache: new Map<string, boolean>(),
  };
}

function nameScorePrepared(query: string, normalizedName: string): number {
  if (!query || !normalizedName) return 0;
  if (query === normalizedName) return 1;
  if (normalizedName.startsWith(query)) return 0.88;
  if (normalizedName.includes(query)) return 0.78;
  return 0;
}

function classificationMatchScorePrepared(prepared: PreparedExactQuery, meta: FamilyLexicalMetadata): number {
  if (meta.canonicalClass && prepared.canonicalClass) {
    return meta.canonicalClass === prepared.canonicalClass ? 0.75 : 0;
  }
  if (!meta.normalizedClass || !prepared.wordBoundaryRegex) return 0;
  if (prepared.isBareSerif && SANS_WORD_RE.test(meta.normalizedClass)) return 0;
  let matched = prepared.classRegexCache.get(meta.normalizedClass);
  if (matched === undefined) {
    matched = prepared.wordBoundaryRegex.test(meta.normalizedClass);
    prepared.classRegexCache.set(meta.normalizedClass, matched);
  }
  return matched ? 0.7 : 0;
}

export function exactMatchScorePrepared(prepared: PreparedExactQuery, meta: FamilyLexicalMetadata): number {
  if (!prepared.tokens.length) return 0;
  const excludeSerifToken = prepared.isBareSerif && meta.hasSansToken;
  let matches = 0;
  for (let i = 0; i < prepared.tokens.length; i++) {
    const token = prepared.tokens[i]!;
    if (excludeSerifToken && token === "serif") continue;
    if (meta.tokenSet.has(token)) matches++;
  }
  const tokenScore = matches / prepared.tokens.length;
  return clamp01(
    Math.max(
      nameScorePrepared(prepared.query, meta.normalizedName),
      tokenScore,
      classificationMatchScorePrepared(prepared, meta),
    ),
  );
}
