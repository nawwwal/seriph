import { normalizeFontFamilyName } from './fontLoadRegistry';

const SAMPLE_PADDING = 2;
const ALPHA_THRESHOLD = 24;
const MAX_GROWTH = 2.2;
const MAX_FRAME_INK_COVERAGE = 0.3;
const MAX_GROWN_INK_COVERAGE = 0.12;
const MIN_DENSE_FACE_SCALE = 0.78;
const MIN_GROWN_DENSE_SCALE = 0.65;
const MAX_DENSITY_CACHE_ENTRIES = 512;

interface DensityCacheEntry {
  density: number;
  family: string;
}

const inkDensityCache = new Map<string, DensityCacheEntry>();
let sharedCanvas: HTMLCanvasElement | null = null;
let sharedContext: CanvasRenderingContext2D | null = null;

function getSharedCanvasContext(): {
  canvas: HTMLCanvasElement;
  context: CanvasRenderingContext2D;
} | null {
  if (!sharedCanvas || !sharedContext) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    sharedCanvas = canvas;
    sharedContext = context;
  }
  return { canvas: sharedCanvas, context: sharedContext };
}

function getCachedDensity(cacheKey: string): number | undefined {
  const entry = inkDensityCache.get(cacheKey);
  if (!entry) return undefined;
  inkDensityCache.delete(cacheKey);
  inkDensityCache.set(cacheKey, entry);
  return entry.density;
}

function setCachedDensity(cacheKey: string, family: string, density: number): void {
  if (inkDensityCache.has(cacheKey)) {
    inkDensityCache.delete(cacheKey);
  } else if (inkDensityCache.size >= MAX_DENSITY_CACHE_ENTRIES) {
    const oldestKey = inkDensityCache.keys().next().value;
    if (oldestKey !== undefined) inkDensityCache.delete(oldestKey);
  }
  inkDensityCache.set(cacheKey, { density, family });
}

/** Drop cached ink densities for a family once its real FontFace finishes loading. */
export function invalidateSpecimenInkDensityForFamily(family: string): void {
  const target = normalizeFontFamilyName(family);
  if (!target) return;
  for (const [key, entry] of inkDensityCache) {
    if (entry.family === target) inkDensityCache.delete(key);
  }
}

/** Clear cached densities and shared canvas state (primarily for tests). */
export function clearSpecimenInkDensityCache(): void {
  inkDensityCache.clear();
  sharedCanvas = null;
  sharedContext = null;
}

/** Estimate how densely a font fills the visible bounds of one specimen. */
export function measureSpecimenInkDensity(
  element: HTMLElement,
  text: string,
): number | undefined {
  const style = getComputedStyle(element);
  const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  const cacheKey = `${font}\u0000${text}`;
  const cached = getCachedDensity(cacheKey);
  if (cached !== undefined) return cached;

  const surface = getSharedCanvasContext();
  if (!surface) return undefined;
  const { canvas, context } = surface;

  context.font = font;
  const metrics = context.measureText(text);
  const inkWidth = Math.ceil(metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight);
  const inkHeight = Math.ceil(metrics.actualBoundingBoxAscent + metrics.actualBoundingBoxDescent);
  if (inkWidth <= 0 || inkHeight <= 0) return undefined;

  canvas.width = inkWidth + SAMPLE_PADDING * 2;
  canvas.height = inkHeight + SAMPLE_PADDING * 2;
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.font = font;
  context.fillStyle = '#000';
  context.textBaseline = 'alphabetic';
  context.fillText(
    text,
    SAMPLE_PADDING + metrics.actualBoundingBoxLeft,
    SAMPLE_PADDING + metrics.actualBoundingBoxAscent,
  );

  try {
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let inkPixels = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] > ALPHA_THRESHOLD) inkPixels += 1;
    }
    const density = inkPixels / (inkWidth * inkHeight);
    const primaryFamily = normalizeFontFamilyName(style.fontFamily.split(',')[0] ?? '');
    setCachedDensity(cacheKey, primaryFamily, density);
    return density;
  } catch {
    return undefined;
  }
}

interface SpecimenScaleInput {
  allowGrowth: boolean;
  frame: HTMLElement;
  minFill: number;
  preferredScale: number;
  targetFill: number;
  text: string;
  textElement: HTMLElement;
}

/** Calculate one bounded optical correction from rendered font metrics. */
export function calculateSpecimenScale({
  allowGrowth,
  frame,
  minFill,
  preferredScale,
  targetFill,
  text,
  textElement,
}: SpecimenScaleInput): number {
  const fill = textElement.offsetWidth / frame.clientWidth;
  let scale = Math.min(
    preferredScale,
    (frame.clientWidth - 1) / textElement.offsetWidth,
  );
  if (allowGrowth && scale === 1 && fill < minFill) {
    scale = Math.min(MAX_GROWTH, targetFill / fill);
  }

  if (!allowGrowth && preferredScale > 1) return scale;
  const density = measureSpecimenInkDensity(textElement, text);
  if (density === undefined) return scale;
  const heightFill = Math.min(1, textElement.offsetHeight / frame.clientHeight);
  const fittedCoverage = density * Math.min(1, fill) * heightFill * scale * scale;
  const coverageLimit = scale > 1
    ? MAX_GROWN_INK_COVERAGE
    : MAX_FRAME_INK_COVERAGE;
  if (fittedCoverage <= coverageLimit) return scale;
  const densityFloor = scale > 1 ? MIN_GROWN_DENSE_SCALE : MIN_DENSE_FACE_SCALE;
  return scale * Math.max(densityFloor, Math.sqrt(coverageLimit / fittedCoverage));
}
