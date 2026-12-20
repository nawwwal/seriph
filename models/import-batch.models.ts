export type RetryTarget =
  | { kind: 'source'; sourceId: string }
  | { kind: 'item'; itemId: string }
  | { kind: 'family'; familyPlanId: string }
  | { kind: 'enrichment'; jobId: string };

export interface CreateBatchInput { label: string; expectedSourceCount: number; idempotencyKey: string; }
export interface CreatedBatch { batchId: string; }
export interface SourceRegistrationInput { sourceId: string; originalName: string; relativePath: string; size: number; declaredContentType?: string; }
export interface RegisteredSource extends SourceRegistrationInput { accepted: boolean; storagePath?: string; state?: 'uploading' | 'failed'; errorCode?: string; }
export interface UploadFailure { state: 'upload_failed' | 'canceled'; detail: string; }
export interface DurableUploadSource { sourceId: string; file: File; relativePath: string; }
export interface RecoverySource { sourceId: string; originalName: string; relativePath: string; size: number; }
export type DurableUploadPhase = 'setup' | 'creating' | 'registering' | 'resuming' | 'sealing' | 'uploading' | 'completed';
export interface FastIngestFamilyResult { familyId: string; slug: string; name: string; styleCount: number; }
export interface FastIngestFailure { filename: string; error: string; }
export interface DurableUploadSuccess { ok: true; batchId: string; phase: 'completed'; families?: FastIngestFamilyResult[]; failed?: FastIngestFailure[]; }
export interface DurableUploadFailure { ok: false; phase: Exclude<DurableUploadPhase, 'completed'>; mutationStarted: boolean; error: unknown; }
export type DurableUploadResult = DurableUploadSuccess | DurableUploadFailure;
export interface RecoverySession { ownerId: string; batchId: string; idempotencyKey: string; sourceIds: string[]; sources: RecoverySource[]; }
export interface DurableUploadDeps {
  create(input: CreateBatchInput): Promise<CreatedBatch>;
  register(batchId: string, sources: SourceRegistrationInput[]): Promise<RegisteredSource[]>;
  seal(batchId: string): Promise<void>;
  resume(session: RecoverySession, sources: SourceRegistrationInput[]): Promise<RegisteredSource[]>;
  upload(source: RegisteredSource, file: File, onProgress: (percent: number) => void): Promise<void>;
  fail(batchId: string, sourceId: string, error: UploadFailure): Promise<void>;
  progress?(sourceId: string, percent: number): void;
  clearProgress?(sourceId: string): void;
  cancelled?(): boolean;
  persist?(session: RecoverySession): void;
  clearPersisted?(): void;
  batchReady?(batchId: string): void;
}
