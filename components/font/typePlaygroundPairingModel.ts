import type { Font, FontFamily } from '@/models/font.models';
import type { FacePlaygroundState } from './typePlaygroundState';

export type PlaygroundMode = 'single' | 'waterfall' | 'pairing';
export type PairingLayout = 'article' | 'hierarchy' | 'side-by-side';

export const WATERFALL_SIZES = [72, 48, 36, 24, 18, 14, 12] as const;

export const PLAYGROUND_MODE_OPTIONS = [
  { value: 'single', label: 'Single' },
  { value: 'waterfall', label: 'Waterfall' },
  { value: 'pairing', label: 'Pairing' },
] as const;

export const PAIRING_LAYOUT_OPTIONS = [
  { value: 'article', label: 'Article' },
  { value: 'hierarchy', label: 'Hierarchy' },
  { value: 'side-by-side', label: 'Side by Side' },
] as const;

export const DEFAULT_PAIRING_HEADING_SIZE = 48;
export const DEFAULT_PAIRING_SUBHEADING_SIZE = 24;
export const DEFAULT_PAIRING_BODY_SIZE = 18;

export interface PairingTarget {
  id: string;
  slug: string;
  name: string;
}

export interface PairingCssSlot {
  familyName: string;
  face: Font;
  state: FacePlaygroundState;
  fontSize?: number;
}

export interface PairingTextState {
  heading: string;
  subheading: string;
  body: string;
  headingSize: number;
  bodySize: number;
  layout: PairingLayout;
  swapped: boolean;
}

export function defaultPairingHeading(primaryName: string, secondaryName?: string): string {
  return secondaryName
    ? `${primaryName} paired with ${secondaryName}`
    : `Type specimen in ${primaryName}`;
}

export function defaultPairingSubheading(): string {
  return 'Balancing display character with clear editorial rhythm across sizes.';
}

export function defaultPairingBody(): string {
  return 'Good typography establishes hierarchy without shouting. Compare proportions, x-height, stroke contrast, and spacing as both families work together in a live layout.';
}

export function createPairingTextState(primaryName: string, secondaryName?: string): PairingTextState {
  return {
    heading: defaultPairingHeading(primaryName, secondaryName),
    subheading: defaultPairingSubheading(),
    body: defaultPairingBody(),
    headingSize: DEFAULT_PAIRING_HEADING_SIZE,
    bodySize: DEFAULT_PAIRING_BODY_SIZE,
    layout: 'article',
    swapped: false,
  };
}

export function suggestedPairingTargets(family: FontFamily): PairingTarget[] {
  return (family.metadata?.enrichment?.pairingFamilies ?? []).map((pair) => ({
    id: pair.id,
    slug: pair.slug,
    name: pair.name,
  }));
}

export function resolvePairingRoles<T>(primary: T, secondary: T, swapped: boolean): { heading: T; body: T } {
  return swapped ? { heading: secondary, body: primary } : { heading: primary, body: secondary };
}
