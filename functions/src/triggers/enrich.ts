import { onDocumentWritten } from "firebase-functions/v2/firestore";
import { getFirestore } from "firebase-admin/firestore";
import { importBatchRef } from "../imports/store/paths";
import { firestoreReconcileDependencies, reconcileBatch } from "../imports/reconcile/reconcileBatch";
import { enrichmentTerminal } from "../imports/reconcile/reconcileBatchSupport";

type JobData = Record<string, unknown> | undefined;

export function shouldReconcileEnrichmentTransition(before: JobData, after: JobData): boolean {
  if (!after || typeof after.ownerId !== "string" || typeof after.batchId !== "string") return false;
  return enrichmentTerminal(after) && before?.state !== after.state;
}

export const syncEnrichmentBatchStatus = onDocumentWritten({
  document: "enrichmentJobs/{jobId}", region: "asia-southeast1", memory: "512MiB",
}, async (event) => {
  const before = event.data?.before.data() as JobData;
  const job = event.data?.after.data() as JobData;
  if (!shouldReconcileEnrichmentTransition(before, job)) return;
  const db = getFirestore();
  const ref = importBatchRef(db, job!.ownerId as string, job!.batchId as string);
  if (!(await ref.get()).exists) return;
  await reconcileBatch(ref, firestoreReconcileDependencies(db));
});
