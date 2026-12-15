import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import type { FontFace } from '../models/catalog.models';

let aliasCounter = 0;

export interface SpecimenResult {
  png: Buffer;
  mimeType: 'image/png';
}

export interface SpecimenFaceInput {
  label: string;
  buffer: Buffer;
}

export function renderSpecimen(fontBuffer: Buffer): SpecimenResult | null {
  const alias = `SeriphSpecimen_${process.pid}_${aliasCounter++}`;
  try {
    if (!GlobalFonts.register(fontBuffer, alias)) return null;
  } catch {
    return null;
  }

  const canvas = createCanvas(1024, 576);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1024, 576);
  ctx.fillStyle = '#0b0b0b';
  ctx.textBaseline = 'alphabetic';

  const lines: Array<{ size: number; y: number; text: string }> = [
    { size: 96, y: 120, text: 'Aa Bb Cc Dd Ee' },
    { size: 44, y: 210, text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' },
    { size: 44, y: 270, text: 'abcdefghijklmnopqrstuvwxyz' },
    { size: 44, y: 330, text: '0123456789 & ? ! @ # $ % ( )' },
    { size: 40, y: 420, text: 'The quick brown fox jumps over' },
    { size: 40, y: 470, text: 'the lazy dog. Pack five boxes.' },
    { size: 26, y: 540, text: 'Sphinx of black quartz, judge my vow — 1234567890' },
  ];

  for (const line of lines) {
    ctx.font = `${line.size}px "${alias}"`;
    ctx.fillText(line.text, 40, line.y);
  }

  try {
    return { png: canvas.toBuffer('image/png'), mimeType: 'image/png' };
  } catch {
    return null;
  }
}

export function selectSpecimenFaces(faces: readonly FontFace[], coverFaceId?: string): FontFace[] {
  if (faces.length === 0) return [];
  const regular =
    faces.find((f) => f.id === coverFaceId && !f.italic) ??
    [...faces].filter((f) => !f.italic).sort((a, b) => Math.abs((a.weight || 400) - 400) - Math.abs((b.weight || 400) - 400))[0] ??
    faces[0]!;
  const bold = [...faces]
    .filter((f) => !f.italic && f.id !== regular.id && (f.weight || 400) >= 600)
    .sort((a, b) => (b.weight || 400) - (a.weight || 400))[0];
  const italic = [...faces]
    .filter((f) => f.italic && f.id !== regular.id && f.id !== bold?.id)
    .sort((a, b) => Math.abs((a.weight || 400) - 400) - Math.abs((b.weight || 400) - 400))[0];
  return [regular, bold, italic].filter((face): face is FontFace => Boolean(face));
}

export function renderFamilySpecimenSheet(entries: readonly SpecimenFaceInput[]): SpecimenResult | null {
  if (entries.length === 0) return null;
  if (entries.length === 1) return renderSpecimen(entries[0]!.buffer);

  const registered: Array<{ label: string; alias: string }> = [];
  for (const entry of entries) {
    const alias = `SeriphSheet_${process.pid}_${aliasCounter++}`;
    try {
      if (GlobalFonts.register(entry.buffer, alias)) registered.push({ label: entry.label, alias });
    } catch {
      continue;
    }
  }
  if (registered.length === 0) return null;

  const canvas = createCanvas(1024, 640);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1024, 640);
  ctx.fillStyle = '#0b0b0b';
  ctx.textBaseline = 'alphabetic';

  const primary = registered[0]!;
  ctx.font = `84px "${primary.alias}"`;
  ctx.fillText('Aa Bb Gg Rr Qq', 40, 104);
  ctx.font = `36px "${primary.alias}"`;
  ctx.fillText('ABCDEFGHIJKLMNOPQRSTUVWXYZ', 40, 168);
  ctx.fillText('abcdefghijklmnopqrstuvwxyz 0123456789', 40, 218);

  let y = 296;
  for (const item of registered.slice(1, 3)) {
    ctx.font = `14px sans-serif`;
    ctx.fillText(item.label.toUpperCase(), 40, y - 34);
    ctx.font = `44px "${item.alias}"`;
    ctx.fillText('Hamburgefontsiv & ? ! 123', 40, y + 6);
    y += 108;
  }

  ctx.font = `24px "${primary.alias}"`;
  ctx.fillText('The quick brown fox jumps over the lazy dog — Sphinx of black quartz.', 40, Math.max(y + 28, 568));

  try {
    return { png: canvas.toBuffer('image/png'), mimeType: 'image/png' };
  } catch {
    return null;
  }
}
