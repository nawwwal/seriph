export function fastIngestUrl(environment: { NEXT_PUBLIC_FAST_INGEST_URL?: string }): string {
  return (environment.NEXT_PUBLIC_FAST_INGEST_URL ?? '').trim();
}

export function canUseFastIngest(files: ReadonlyArray<{ file: { name: string } }>): boolean {
  if (!fastIngestUrl({ NEXT_PUBLIC_FAST_INGEST_URL: process.env.NEXT_PUBLIC_FAST_INGEST_URL })) return false;
  if (files.length === 0 || files.length > 24) return false;
  return files.every((entry) => /\.(ttf|otf|woff|woff2)$/i.test(entry.file.name));
}
