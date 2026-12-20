import { FieldValue, type DocumentSnapshot, type Firestore, type QueryDocumentSnapshot } from "firebase-admin/firestore";
import type { ImportTaskPayload } from "../tasks/enqueue";
import type { PendingImportDispatch } from "./pendingDispatch";
import { pendingDispatch } from "./pendingDispatch";
import type { TerminalRecord } from "./reconcileBatchSupport";
import { decideStaleRecovery, MAX_BATCH_RECOVERY_ATTEMPTS, reconcileDispatch, type RecoveryBatchRef, type RecoveryPlanInput, type StaleRecoveryDecision } from "./staleRecoveryPlan";

export { decideStaleRecovery, MAX_BATCH_RECOVERY_ATTEMPTS, reconcileDispatch, type RecoveryBatchRef, type RecoveryPlanInput, type StaleRecoveryDecision };

const millis = (value: unknown): number =>
  typeof value === "number" ? value : value && typeof (value as { toMillis?: () => number }).toMillis === "function" ? (value as { toMillis: () => number }).toMillis() : 0;

export async function recoverStaleBatchInTx(
  db: Firestore,
  batch: RecoveryBatchRef,
  staleBefore: number,
  enqueue?: (task: ImportTaskPayload) => Promise<unknown>,
): Promise<boolean> {
  let extraTasks: ImportTaskPayload[] = [];
  const handled = await db.runTransaction(async (tx) => {
    const ref = db.doc(batch.documentPath);
    const snap = await tx.get(ref);
    const data = snap.data() as TerminalRecord | undefined;
    if (!snap.exists || !data || data.outcome !== "active" || millis(data.updatedAt) > staleBefore) return false;
    if (pendingDispatch(data.pendingDispatch)) return true;

    const declaredVersion = Number(data.planVersion ?? 0);
    const [sources, items, planSnap] = await Promise.all([
      tx.get(ref.collection("sources")),
      tx.get(ref.collection("items")),
      declaredVersion >= 1 ? tx.get(ref.collection("plans").doc(String(declaredVersion))) : tx.get(ref.collection("plans").limit(1)),
    ]);
    const planDoc: DocumentSnapshot | undefined = "docs" in planSnap ? (planSnap.docs[0] as QueryDocumentSnapshot | undefined) : planSnap.exists ? planSnap : undefined;
    const planVersion = planDoc ? Number(planDoc.id) || Math.max(1, declaredVersion) : Math.max(0, declaredVersion);
    const applySnap = planDoc ? await tx.get(planDoc.ref.collection("applyTasks")) : null;
    const decision = decideStaleRecovery({
      batch, batchData: data,
      sources: sources.docs.map((doc) => ({ id: doc.id, data: doc.data() })),
      items: items.docs.map((doc) => ({ id: doc.id, data: doc.data() })),
      plan: planDoc?.exists ? (planDoc.data() as TerminalRecord) : null,
      planVersion,
      applyTasks: applySnap ? applySnap.docs.map((doc) => ({ id: doc.id, data: doc.data() })) : [],
    });
    const now = FieldValue.serverTimestamp();
    if (decision.kind === "reconcile_only") {
      batch.pendingDispatch = decision.pending;
      tx.update(ref, { pendingDispatch: decision.pending, reconciliation: { state: "scheduled", requestedAt: now }, recovery: { state: "reconciling", attempts: decision.attempts, updatedAt: now }, updatedAt: now });
      return true;
    }
    if (decision.kind === "seal_and_reconcile") {
      decision.sourceIds.forEach((id) => tx.update(ref.collection("sources").doc(id), { state: "timed_out", timedOutAt: now, updatedAt: now }));
      batch.pendingDispatch = decision.pending;
      tx.update(ref, { sealed: true, pendingDispatch: decision.pending, reconciliation: { state: "scheduled", requestedAt: now }, recovery: { state: "queued", task: "reconcile_batch", attempts: decision.attempts, updatedAt: now }, updatedAt: now });
      return true;
    }
    if (decision.kind === "retry_task") {
      const pending: PendingImportDispatch = { token: `recovery:${decision.task.kind}:${decision.task.resourceId}:${decision.attempts}`, task: decision.task };
      if (planDoc && decision.applyTaskIds.length > 0) {
        decision.applyTaskIds.forEach((id) => tx.update(planDoc.ref.collection("applyTasks").doc(id), { status: "enqueued", attempts: decision.attempts, updatedAt: now }));
      }
      extraTasks = decision.extraTasks;
      batch.pendingDispatch = pending;
      tx.update(ref, { pendingDispatch: pending, recovery: { state: "queued", task: decision.task.kind, attempts: decision.attempts, updatedAt: now }, updatedAt: now });
      return true;
    }
    decision.staleSourceIds.forEach((id) => tx.update(ref.collection("sources").doc(id), { state: "timed_out", timedOutAt: now, updatedAt: now }));
    decision.staleItemIds.forEach((id) => tx.update(ref.collection("items").doc(id), { state: "failed", failureCode: "stale_batch", updatedAt: now }));
    if (planDoc) decision.staleApplyTaskIds.forEach((id) => tx.update(planDoc.ref.collection("applyTasks").doc(id), { status: "failed", lastError: "stale_batch", retryable: true, updatedAt: now }));
    batch.pendingDispatch = decision.pending;
    tx.update(ref, { outcome: decision.outcome, status: "stalled", failureCode: "stale_batch", stalledAt: now, reconciliation: { state: "scheduled", requestedAt: now }, recovery: { state: "exhausted", attempts: decision.attempts, updatedAt: now }, pendingDispatch: decision.pending, updatedAt: now });
    return true;
  });
  if (handled && extraTasks.length > 0 && enqueue) {
    await Promise.allSettled(extraTasks.map((task) => enqueue(task)));
  }
  return handled;
}
