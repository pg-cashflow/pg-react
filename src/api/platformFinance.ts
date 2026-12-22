import { apiFetch, unwrapList } from "./client";
import type {
  PlatformRefundDeadLetterItem,
  PlatformRefundDeadLetterDetail,
  PlatformRefundRecoveryResult,
  PlatformPayoutReconciliationCase,
  PayoutReconciliationCaseEvent,
  PlatformPayoutBatch,
  PlatformPayoutBatchApprovalCase,
  PayoutExceptionItem,
} from "@pg/types";

// ─── Refund dead-letter queue ───────────────────────────────────────────────

export interface ListPlatformRefundDeadLettersParams {
  status?: string;
  limit?: number;
  offset?: number;
  property_id?: string;
}

export interface PlatformRefundDeadLetterPage {
  items: PlatformRefundDeadLetterItem[];
  total: number;
  limit: number;
  offset: number;
}

export const listPlatformRefundDeadLetters = async (
  params?: ListPlatformRefundDeadLettersParams
): Promise<PlatformRefundDeadLetterPage> => {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.limit != null) sp.set("limit", String(params.limit));
  if (params?.offset != null) sp.set("offset", String(params.offset));
  if (params?.property_id) sp.set("property_id", params.property_id);
  const qs = sp.toString();
  const data = await apiFetch<Partial<PlatformRefundDeadLetterPage>>(
    `/platform/refunds/dead-letters${qs ? `?${qs}` : ""}`
  );
  const items = unwrapList(data as { items: PlatformRefundDeadLetterItem[] }, "items");
  return {
    items,
    total: typeof data.total === "number" ? data.total : items.length,
    limit: data.limit ?? params?.limit ?? 50,
    offset: data.offset ?? params?.offset ?? 0,
  };
};

export const getPlatformRefundDeadLetter = async (
  commandId: number
): Promise<PlatformRefundDeadLetterDetail> => {
  return apiFetch<PlatformRefundDeadLetterDetail>(
    `/platform/refunds/dead-letters/${commandId}`
  );
};

export interface ReconcilePlatformRefundInput {
  reason: string;
  expected_fence_token?: number;
}

export const reconcilePlatformRefundDeadLetter = async (
  commandId: number,
  body: ReconcilePlatformRefundInput
): Promise<PlatformRefundRecoveryResult> => {
  return apiFetch<PlatformRefundRecoveryResult>(
    `/platform/refunds/dead-letters/${commandId}/reconcile`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
};

export interface RequeuePlatformRefundInput {
  reason: string;
  confirm: boolean;
  expected_fence_token?: number;
}

export const requeuePlatformRefundDeadLetter = async (
  commandId: number,
  body: RequeuePlatformRefundInput
): Promise<PlatformRefundRecoveryResult> => {
  return apiFetch<PlatformRefundRecoveryResult>(
    `/platform/refunds/dead-letters/${commandId}/requeue`,
    {
      method: "POST",
      body: JSON.stringify(body),
    }
  );
};

// ─── Payout reconciliation cases (maker-checker) ────────────────────────────

export interface PlatformPayoutReconciliationCasePage {
  cases: PlatformPayoutReconciliationCase[];
  total_count: number;
  has_more: boolean;
}

export const listPlatformPayoutReconciliationCases = async (
  status?: string,
  limit = 50,
  offset = 0
): Promise<PlatformPayoutReconciliationCasePage> => {
  const sp = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status && status !== "all") sp.set("status", status);
  const data = await apiFetch<Partial<PlatformPayoutReconciliationCasePage>>(
    `/platform/payouts/reconcile-cases?${sp.toString()}`
  );
  const cases = unwrapList(data as { cases: PlatformPayoutReconciliationCase[] }, "cases");
  return {
    cases,
    total_count: typeof data.total_count === "number" ? data.total_count : cases.length,
    has_more: data.has_more ?? false,
  };
};

export const getPlatformPayoutReconciliationCase = async (
  caseId: string
): Promise<{ case: PlatformPayoutReconciliationCase }> => {
  return apiFetch<{ case: PlatformPayoutReconciliationCase }>(
    `/platform/payouts/reconcile-cases/${caseId}`
  );
};

export const listPlatformPayoutReconciliationCaseEvents = async (
  caseId: string
): Promise<{ events: PayoutReconciliationCaseEvent[] }> => {
  const data = await apiFetch<{ events?: PayoutReconciliationCaseEvent[] }>(
    `/platform/payouts/reconcile-cases/${caseId}/events`
  );
  return { events: unwrapList(data as { events: PayoutReconciliationCaseEvent[] }, "events") };
};

export interface CreatePayoutReconciliationCaseInput {
  proposed_status: string;
  utr?: string;
  cf_transfer_id?: string;
  settled_at?: string;
  failure_reason?: string;
  notes: string;
  evidence_ref: string;
  evidence_hash: string;
}

export const createPayoutReconciliationCase = async (
  itemId: string,
  input: CreatePayoutReconciliationCaseInput
): Promise<{ case: PlatformPayoutReconciliationCase }> => {
  return apiFetch<{ case: PlatformPayoutReconciliationCase }>(
    `/platform/payouts/items/${itemId}/reconcile-case`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export const approvePlatformPayoutReconciliationCase = async (
  caseId: string,
  notes?: string
): Promise<{ case: PlatformPayoutReconciliationCase }> => {
  return apiFetch<{ case: PlatformPayoutReconciliationCase }>(
    `/platform/payouts/reconcile-cases/${caseId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ notes: notes ?? "" }),
    }
  );
};

export const rejectPlatformPayoutReconciliationCase = async (
  caseId: string,
  reason: string
): Promise<{ case: PlatformPayoutReconciliationCase }> => {
  return apiFetch<{ case: PlatformPayoutReconciliationCase }>(
    `/platform/payouts/reconcile-cases/${caseId}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ reason }),
    }
  );
};

// ─── Payout batch release approval cases (maker-checker) ─────────────────────

export const listPlatformPayoutBatches = async (
  status?: string,
  limit = 50,
  offset = 0
): Promise<{ batches: PlatformPayoutBatch[] }> => {
  const sp = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status && status !== "all") sp.set("status", status);
  const data = await apiFetch<{ batches?: PlatformPayoutBatch[] }>(
    `/platform/payouts/batches?${sp.toString()}`
  );
  return { batches: unwrapList(data as { batches: PlatformPayoutBatch[] }, "batches") };
};

export interface CreatePayoutBatchApprovalCaseInput {
  notes: string;
  evidence_ref: string;
  evidence_hash: string;
}

export const createPlatformPayoutBatchApprovalCase = async (
  batchId: string,
  input: CreatePayoutBatchApprovalCaseInput
): Promise<{ case: PlatformPayoutBatchApprovalCase }> => {
  return apiFetch<{ case: PlatformPayoutBatchApprovalCase }>(
    `/platform/payouts/batches/${batchId}/approval-cases`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export const listPlatformPayoutBatchApprovalCases = async (
  status?: string,
  limit = 50,
  offset = 0
): Promise<{ cases: PlatformPayoutBatchApprovalCase[] }> => {
  const sp = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status && status !== "all") sp.set("status", status);
  const data = await apiFetch<{ cases?: PlatformPayoutBatchApprovalCase[] }>(
    `/platform/payouts/approval-cases?${sp.toString()}`
  );
  return {
    cases: unwrapList(data as { cases: PlatformPayoutBatchApprovalCase[] }, "cases"),
  };
};

export const getPlatformPayoutBatchApprovalCase = async (
  caseId: string
): Promise<{ case: PlatformPayoutBatchApprovalCase }> => {
  return apiFetch<{ case: PlatformPayoutBatchApprovalCase }>(
    `/platform/payouts/approval-cases/${caseId}`
  );
};

export const approvePlatformPayoutBatchApprovalCase = async (
  caseId: string,
  notes?: string
): Promise<{ batch: PlatformPayoutBatch }> => {
  return apiFetch<{ batch: PlatformPayoutBatch }>(
    `/platform/payouts/approval-cases/${caseId}/approve`,
    {
      method: "POST",
      body: JSON.stringify({ notes: notes ?? "" }),
    }
  );
};

export const rejectPlatformPayoutBatchApprovalCase = async (
  caseId: string,
  rejectionReason: string
): Promise<{ case: PlatformPayoutBatchApprovalCase }> => {
  return apiFetch<{ case: PlatformPayoutBatchApprovalCase }>(
    `/platform/payouts/approval-cases/${caseId}/reject`,
    {
      method: "POST",
      body: JSON.stringify({ rejection_reason: rejectionReason }),
    }
  );
};

// Re-export payout exceptions for convenience (already in payouts.ts but we keep platformFinance self-contained)
export type { PayoutExceptionItem };
