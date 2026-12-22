import type { Font, VariableAxis } from '@/models/font.models';
import { quoteCssFontFamily } from '@/lib/utils/cssFont';
import { getUserFacingOpenTypeFeatures } from './openTypeFeatures';
import { isItalicFace, type FacePlaygroundState } from './typePlaygroundState';
import {
  FONT_SIZE_RANGE,
  letterSpacingCss,
  lineHeightCss,
} from './typePlaygroundUnits';

export {
  createPlaygroundState, defaultSampleText, initialAxisValues, isItalicFace,
  reconcilePlaygroundState, resetFaceState, selectDefaultFace, uniqueFacesById,
} from './typePlaygroundState';
export { buildPlaygroundFaceOptions, buildPlaygroundFaceRegistration } from './typePlaygroundStyles';
export {
  DEFAULT_PAIRING_BODY_SIZE,
  DEFAULT_PAIRING_HEADING_SIZE,
  DEFAULT_PAIRING_SUBHEADING_SIZE,
  PAIRING_LAYOUT_OPTIONS,
  PLAYGROUND_MODE_OPTIONS,
  WATERFALL_SIZES,
  createPairingTextState,
  defaultPairingBody,
  defaultPairingHeading,
  defaultPairingSubheading,
  resolvePairingRoles,
  suggestedPairingTargets,
  type PairingCssSlot,
  type PairingLayout,
  type PairingTarget,
  type PairingTextState,
  type PlaygroundMode,
} from './typePlaygroundPairingModel';

export function clampFontSize(value: number): number {
  return Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, value));
}

export function faceWeightLabel(font: Pick<Font, 'weight' | 'isVariable'>): string | null {
  return font.isVariable ? null : String(font.weight || 400);
}

export function sortFacesForPlayground(fonts: Font[]): Font[] {
  return fonts.toSorted((a, b) => {
    if (a.isVariable !== b.isVariable) return a.isVariable ? -1 : 1;
    if (a.weight !== b.weight) return a.weight - b.weight;
    return a.subfamily.localeCompare(b.subfamily);
  });
}

export function buildVariationSettings(
  axes: VariableAxis[] | undefined,
  values: Record<string, number>
): string | undefined {
  if (!axes?.length) return undefined;
  return axes.map((axis) => `'${axis.tag}' ${values[axis.tag] ?? axis.defaultValue}`).join(', ');
}

export function buildFeatureSettings(
  availableTags: readonly string[] | undefined,
  values: Record<string, boolean> | undefined,
): string | undefined {
  if (!availableTags?.length || !values) return undefined;
  const overrides: Array<[string, number]> = [];
  for (const feature of getUserFacingOpenTypeFeatures(availableTags)) {
    const override = values[feature.tag];
    if (typeof override !== 'boolean' || override === feature.defaultOn) continue;
    overrides.push([feature.tag, override ? 1 : 0]);
  }
  if (overrides.length === 0) return undefined;
  overrides.sort(([a], [b]) => a.localeCompare(b));
  return overrides.map(([tag, value]) => `'${tag}' ${value}`).join(', ');
}

export function serializePlaygroundCss({
  familyName,
  face,
  state,
  fontSize,
}: {
  familyName: string;
  face: Font;
  state: FacePlaygroundState;
  fontSize?: number;
}): string {
  const axes = face.isVariable ? face.variableAxes : undefined;
  const weight = axes?.length ? Math.round(state.axisValues.wght ?? face.weight ?? 400) : face.weight || 400;
  const dynamicItal = Boolean(axes?.some((axis) => axis.tag === 'ital') && (state.axisValues.ital ?? 0) >= 0.5);
  const declarations = [
    `font-family: ${quoteCssFontFamily(familyName)};`,
    `font-weight: ${weight};`,
    `font-style: ${dynamicItal || isItalicFace(face) ? 'italic' : 'normal'};`,
    `font-size: ${clampFontSize(fontSize ?? state.fontSize)}px;`,
    `letter-spacing: ${letterSpacingCss(state.letterSpacingValue, state.letterSpacingMode)};`,
    `line-height: ${lineHeightCss(state.lineHeightValue, state.lineHeightMode)};`,
  ];
  const variations = buildVariationSettings(axes, state.axisValues);
  if (variations) declarations.push(`font-variation-settings: ${variations};`);
  const features = buildFeatureSettings(face.metadata?.openTypeFeatures, state.featureValues);
  if (features) declarations.push(`font-feature-settings: ${features};`);
  return declarations.join('\n');
}

function indentCssBlock(selector: string, comment: string, declarations: string): string {
  const indented = declarations.split('\n').map((line) => `  ${line}`).join('\n');
  return `/* ${comment} */\n${selector} {\n${indented}\n}`;
}

export function serializePairingCss({
  heading,
  body,
}: {
  heading: { familyName: string; face: Font; state: FacePlaygroundState; fontSize?: number };
  body?: { familyName: string; face: Font; state: FacePlaygroundState; fontSize?: number } | null;
}): string {
  const blocks = [
    indentCssBlock('.heading', `Heading: ${heading.familyName}`, serializePlaygroundCss(heading)),
  ];
  if (body) {
    blocks.push(indentCssBlock('.body', `Body: ${body.familyName}`, serializePlaygroundCss(body)));
  }
  return blocks.join('\n\n');
}
