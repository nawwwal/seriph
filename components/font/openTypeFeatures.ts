export type OpenTypeFeatureGroup =
  | 'Ligatures'
  | 'Figures'
  | 'Capitals'
  | 'Stylistic Sets'
  | 'Alternates';

export interface OpenTypeFeatureDefinition {
  tag: string;
  label: string;
  group: OpenTypeFeatureGroup;
  defaultOn: boolean;
}

export interface OpenTypeFeatureGroupBucket {
  group: OpenTypeFeatureGroup;
  features: OpenTypeFeatureDefinition[];
}

export const OPENTYPE_FEATURE_GROUP_ORDER: readonly OpenTypeFeatureGroup[] = [
  'Ligatures',
  'Figures',
  'Capitals',
  'Stylistic Sets',
  'Alternates',
];

const CURATED_FEATURES: readonly OpenTypeFeatureDefinition[] = [
  { tag: 'liga', label: 'Standard Ligatures', group: 'Ligatures', defaultOn: true },
  { tag: 'clig', label: 'Contextual Ligatures', group: 'Ligatures', defaultOn: true },
  { tag: 'dlig', label: 'Discretionary Ligatures', group: 'Ligatures', defaultOn: false },
  { tag: 'hlig', label: 'Historical Ligatures', group: 'Ligatures', defaultOn: false },
  { tag: 'lnum', label: 'Lining Figures', group: 'Figures', defaultOn: false },
  { tag: 'onum', label: 'Oldstyle Figures', group: 'Figures', defaultOn: false },
  { tag: 'pnum', label: 'Proportional Figures', group: 'Figures', defaultOn: false },
  { tag: 'tnum', label: 'Tabular Figures', group: 'Figures', defaultOn: false },
  { tag: 'zero', label: 'Slashed Zero', group: 'Figures', defaultOn: false },
  { tag: 'frac', label: 'Fractions', group: 'Figures', defaultOn: false },
  { tag: 'afrc', label: 'Alternative Fractions', group: 'Figures', defaultOn: false },
  { tag: 'ordn', label: 'Ordinals', group: 'Figures', defaultOn: false },
  { tag: 'sups', label: 'Superscript', group: 'Figures', defaultOn: false },
  { tag: 'subs', label: 'Subscript', group: 'Figures', defaultOn: false },
  { tag: 'sinf', label: 'Scientific Inferiors', group: 'Figures', defaultOn: false },
  { tag: 'numr', label: 'Numerators', group: 'Figures', defaultOn: false },
  { tag: 'dnom', label: 'Denominators', group: 'Figures', defaultOn: false },
  { tag: 'smcp', label: 'Small Capitals', group: 'Capitals', defaultOn: false },
  { tag: 'c2sc', label: 'Caps to Small Caps', group: 'Capitals', defaultOn: false },
  { tag: 'pcap', label: 'Petite Capitals', group: 'Capitals', defaultOn: false },
  { tag: 'c2pc', label: 'Caps to Petite Caps', group: 'Capitals', defaultOn: false },
  { tag: 'unic', label: 'Unicase', group: 'Capitals', defaultOn: false },
  { tag: 'titl', label: 'Titling', group: 'Capitals', defaultOn: false },
  { tag: 'case', label: 'Case-Sensitive Forms', group: 'Capitals', defaultOn: false },
  { tag: 'cpsp', label: 'Capital Spacing', group: 'Capitals', defaultOn: false },
  { tag: 'calt', label: 'Contextual Alternates', group: 'Alternates', defaultOn: true },
  { tag: 'salt', label: 'Stylistic Alternates', group: 'Alternates', defaultOn: false },
  { tag: 'swsh', label: 'Swash', group: 'Alternates', defaultOn: false },
  { tag: 'cswh', label: 'Contextual Swash', group: 'Alternates', defaultOn: false },
  { tag: 'hist', label: 'Historical Forms', group: 'Alternates', defaultOn: false },
  { tag: 'ornm', label: 'Ornaments', group: 'Alternates', defaultOn: false },
  { tag: 'nalt', label: 'Alternate Annotation', group: 'Alternates', defaultOn: false },
];

const FEATURE_BY_TAG = new Map(CURATED_FEATURES.map((feature, index) => [feature.tag, { feature, order: index }]));
const STYLISTIC_SET_RE = /^ss(0[1-9]|1\d|20)$/;
const CHAR_VARIANT_RE = /^cv(0[1-9]|[1-9]\d)$/;

export function lookupOpenTypeFeature(rawTag: string): OpenTypeFeatureDefinition | undefined {
  const tag = rawTag.trim();
  const curated = FEATURE_BY_TAG.get(tag);
  if (curated) return curated.feature;
  const ssMatch = STYLISTIC_SET_RE.exec(tag);
  if (ssMatch) {
    return { tag, label: `Stylistic Set ${ssMatch[1]}`, group: 'Stylistic Sets', defaultOn: false };
  }
  const cvMatch = CHAR_VARIANT_RE.exec(tag);
  if (cvMatch) {
    return { tag, label: `Character Variant ${cvMatch[1]}`, group: 'Alternates', defaultOn: false };
  }
  return undefined;
}

function featureSortRank(tag: string): number {
  const curated = FEATURE_BY_TAG.get(tag);
  if (curated) return curated.order;
  if (tag.startsWith('ss')) return 1000 + Number(tag.slice(2));
  if (tag.startsWith('cv')) return 2000 + Number(tag.slice(2));
  return 3000;
}

export function getUserFacingOpenTypeFeatures(tags: readonly string[] | undefined): OpenTypeFeatureDefinition[] {
  if (!tags?.length) return [];
  const seen = new Set<string>();
  const resolved: OpenTypeFeatureDefinition[] = [];
  for (const rawTag of tags) {
    const feature = lookupOpenTypeFeature(rawTag);
    if (!feature || seen.has(feature.tag)) continue;
    seen.add(feature.tag);
    resolved.push(feature);
  }
  return resolved.toSorted((a, b) => featureSortRank(a.tag) - featureSortRank(b.tag));
}

export function groupOpenTypeFeatures(tags: readonly string[] | undefined): OpenTypeFeatureGroupBucket[] {
  const features = getUserFacingOpenTypeFeatures(tags);
  if (features.length === 0) return [];
  const buckets = new Map<OpenTypeFeatureGroup, OpenTypeFeatureDefinition[]>();
  for (const feature of features) {
    const list = buckets.get(feature.group);
    if (list) list.push(feature);
    else buckets.set(feature.group, [feature]);
  }
  return OPENTYPE_FEATURE_GROUP_ORDER
    .map((group) => ({ group, features: buckets.get(group) ?? [] }))
    .filter((bucket) => bucket.features.length > 0);
}

export function isOpenTypeFeatureEnabled(
  feature: OpenTypeFeatureDefinition,
  values: Record<string, boolean> | undefined,
): boolean {
  const override = values?.[feature.tag];
  return typeof override === 'boolean' ? override : feature.defaultOn;
}

export function toggleOpenTypeFeatureValue(
  values: Record<string, boolean> | undefined,
  tag: string,
  nextEnabled: boolean,
): Record<string, boolean> {
  const feature = lookupOpenTypeFeature(tag);
  const next = { ...(values ?? {}) };
  if (!feature || nextEnabled === feature.defaultOn) {
    delete next[tag];
    return next;
  }
  next[feature.tag] = nextEnabled;
  return next;
}
