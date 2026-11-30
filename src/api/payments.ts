import { apiFetch, unwrapList } from "./client";
import type {
  DailySettlementBalance,
  GatewayRefund,
  ImportResult,
  MatchedBy,
  OwnerRefundInput,
  Payment,
  ReconciliationSummary,
  RefundProviderStatus,
  UnmatchedGatewayReceipt,
} from "@pg/types";

export interface PaymentsPage {
  payments: Payment[];
  limit: number;
  next_cursor?: string | null;
  next_cursor_id?: string | null;
}

export interface GetPaymentsPageParams {
  matchedBy?: MatchedBy;
  cursor?: string;
  cursorId?: string;
  limit?: number;
}

export const getPaymentsPage = async (params: GetPaymentsPageParams = {}): Promise<PaymentsPage> => {
  const sp = new URLSearchParams();
  if (params.matchedBy) sp.set("matched_by", params.matchedBy);
  if (params.cursor) sp.set("cursor", params.cursor);
  if (params.cursorId) sp.set("cursor_id", params.cursorId);
  if (params.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  const data = await apiFetch<Partial<PaymentsPage>>(`/owner/payments${qs ? `?${qs}` : ""}`);
  return {
    payments: unwrapList(data as { payments: Payment[] }, "payments"),
    limit: typeof data.limit === "number" ? data.limit : params.limit ?? 50,
    next_cursor: data.next_cursor ?? null,
    next_cursor_id: data.next_cursor_id ?? null,
  };
};

export const getPayments = async (matchedBy?: MatchedBy): Promise<Payment[]> => {
  const page = await getPaymentsPage({ matchedBy });
  return page.payments;
};

export const requestRefundOTP = (paymentId: string): Promise<{ channel: string; destination: string }> =>
  apiFetch(`/owner/payments/${paymentId}/refund/request-otp`, { method: "POST", body: "{}" });

export interface PaymentRefundSummary {
  id: string;
  refund_reference?: string;
  amount_paise: number;
  status: string;
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface PaymentRefundHistory {
  payment_id: string;
  original_amount_paise: number;
  refunded_amount_paise: number;
  reserved_amount_paise: number;
  remaining_refundable_paise: number;
  refund_eligible: boolean;
  refund_window_days: number;
  refunds: PaymentRefundSummary[];
  pending_operation?: PaymentRefundSummary | null;
}

export const getPaymentRefundHistory = (paymentId: string): Promise<PaymentRefundHistory> =>
  apiFetch<PaymentRefundHistory>(`/owner/payments/${paymentId}/refunds`);

export interface RefundApprovalDecision {
  approver_id: string;
  approver_role: string;
  approved_at: string;
  note?: string;
}

export interface RefundApprovalRequest {
  id: string;
  property_id: string;
  payment_id: string;
  tenant_id: string;
  amount_paise: number;
  reason: string;
  idempotency_key: string;
  requested_by: string;
  requested_by_role: string;
  status: "pending" | "partially_approved" | "approved" | "rejected" | "dispatched" | "cancelled";
  required_approvals: number;
  approvals: RefundApprovalDecision[];
  rejected_by?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  refund_id?: string | null;
  created_at: string;
  updated_at: string;
}

export const listRefundApprovalRequests = (
  status?: string
): Promise<{ refund_requests: RefundApprovalRequest[] }> => {
  const query = status ? `?status=${encodeURIComponent(status)}` : "";
  return apiFetch<{ refund_requests: RefundApprovalRequest[] }>(`/owner/refund-requests${query}`);
};

export const createRefundApprovalRequest = (
  paymentId: string,
  input: { amount_paise: number; reason: string },
  idempotencyKey?: string
): Promise<{ message: string; refund_request: RefundApprovalRequest }> => {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (idempotencyKey) {
    headers["X-Idempotency-Key"] = idempotencyKey;
  }
  return apiFetch<{ message: string; refund_request: RefundApprovalRequest }>(
    `/owner/payments/${paymentId}/refund/requests`,
    {
      method: "POST",
      headers,
      body: JSON.stringify(input),
    }
  );
};

export const approveRefundApprovalRequest = (
  requestId: string,
  input?: { note?: string; otp?: string }
): Promise<{ message: string; refund_request: RefundApprovalRequest }> => {
  return apiFetch<{ message: string; refund_request: RefundApprovalRequest }>(
    `/owner/refund-requests/${requestId}/approve`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input || {}),
    }
  );
};

export const rejectRefundApprovalRequest = (
  requestId: string,
  reason: string
): Promise<{ message: string; refund_request: RefundApprovalRequest }> => {
  return apiFetch<{ message: string; refund_request: RefundApprovalRequest }>(
    `/owner/refund-requests/${requestId}/reject`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason }),
    }
  );
};

export const refundPayment = async (
  paymentId: string,
  input: OwnerRefundInput,
  idempotencyKey?: string
): Promise<GatewayRefund> => {
  const key =
    idempotencyKey ||
    (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `ref_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`);

  const res = await apiFetch<GatewayRefund | { message: string; refund: GatewayRefund }>(
    `/owner/payments/${paymentId}/refund`,
    {
      method: "POST",
      headers: {
        "Idempotency-Key": key,
      },
      body: JSON.stringify(input),
    }
  );

  if (res && typeof res === "object" && "refund" in res && res.refund) {
    return res.refund;
  }
  return res as GatewayRefund;
};

export const getReconciliation = (period?: string): Promise<ReconciliationSummary> => {
  const qs = period ? `?period=${encodeURIComponent(period)}` : "";
  return apiFetch<ReconciliationSummary>(`/owner/reconciliation${qs}`);
};

export const importStatements = (file: File): Promise<ImportResult> => {
  const fd = new FormData();
  fd.append("file", file);
  return apiFetch("/owner/statements/import", { method: "POST", body: fd });
};

export const getDailySettlementBalance = (date?: string): Promise<DailySettlementBalance> => {
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  return apiFetch<DailySettlementBalance>(`/owner/settlements/eod-balance${qs}`);
};

export const runDailySettlementBalance = (date?: string): Promise<DailySettlementBalance> => {
  return apiFetch<DailySettlementBalance>("/owner/settlements/eod-balance/run", {
    method: "POST",
    body: JSON.stringify(date ? { date } : {}),
  });
};

export const getDailySettlementHistory = async (
  limit = 30
): Promise<DailySettlementBalance[]> => {
  const data = await apiFetch<{ balances: DailySettlementBalance[]; total: number }>(
    `/owner/settlements/eod-balance/history?limit=${limit}`
  );
  return data.balances || [];
};

export interface UnappliedReceiptsListResponse {
  unapplied_receipts: UnmatchedGatewayReceipt[];
  count: number;
}

export const listUnappliedReceipts = async (status?: string): Promise<UnmatchedGatewayReceipt[]> => {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  const data = await apiFetch<Partial<UnappliedReceiptsListResponse>>(`/owner/payments/unapplied-receipts${qs}`);
  return unwrapList(data as { unapplied_receipts: UnmatchedGatewayReceipt[] }, "unapplied_receipts");
};

export const getUnappliedReceipt = async (id: string): Promise<UnmatchedGatewayReceipt> => {
  const data = await apiFetch<{ unapplied_receipt: UnmatchedGatewayReceipt }>(
    `/owner/payments/unapplied-receipts/${encodeURIComponent(id)}`
  );
  return data.unapplied_receipt;
};

export interface UnappliedCreditInput {
  idempotency_key: string;
  notes?: string;
  step_up_auth?: {
    otp?: string;
    step_up_token?: string;
  };
}

export const applyUnappliedReceiptCredit = (
  id: string,
  input: UnappliedCreditInput
): Promise<{ status: string; action: string; payment?: Payment; receipt?: UnmatchedGatewayReceipt }> =>
  apiFetch(`/owner/payments/unapplied-receipts/${encodeURIComponent(id)}/credit`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotency_key,
    },
    body: JSON.stringify(input),
  });

export const requestUnappliedReceiptRefundOTP = (
  id: string
): Promise<{ channel: string; destination: string }> =>
  apiFetch(`/owner/payments/unapplied-receipts/${encodeURIComponent(id)}/refund/request-otp`, {
    method: "POST",
    body: "{}",
  });

export interface UnappliedRefundInput {
  idempotency_key: string;
  reason: string;
  notes?: string;
  step_up_auth?: {
    otp?: string;
    step_up_token?: string;
  };
}

export const refundUnappliedReceipt = (
  id: string,
  input: UnappliedRefundInput
): Promise<GatewayRefund | { message: string }> =>
  apiFetch(`/owner/payments/unapplied-receipts/${encodeURIComponent(id)}/refund`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": input.idempotency_key,
    },
    body: JSON.stringify(input),
  });

export interface OwnerRefundsListResponse {
  refunds: GatewayRefund[];
  count: number;
  limit: number;
  offset: number;
}

export const listOwnerRefunds = async (params?: {
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<OwnerRefundsListResponse> => {
  const sp = new URLSearchParams();
  if (params?.status) sp.set("status", params.status);
  if (params?.limit !== undefined) sp.set("limit", String(params.limit));
  if (params?.offset !== undefined) sp.set("offset", String(params.offset));
  const qs = sp.toString();
  const data = await apiFetch<Partial<OwnerRefundsListResponse>>(`/owner/refunds${qs ? `?${qs}` : ""}`);
  const refunds = unwrapList(data as { refunds: GatewayRefund[] }, "refunds");
  return {
    refunds,
    count: typeof data.count === "number" ? data.count : refunds.length,
    limit: typeof data.limit === "number" ? data.limit : params?.limit ?? 50,
    offset: typeof data.offset === "number" ? data.offset : params?.offset ?? 0,
  };
};

export const checkRefundProviderStatus = (
  paymentId: string,
  refundId: string
): Promise<RefundProviderStatus> =>
  apiFetch<RefundProviderStatus>(
    `/owner/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}/provider-status`
  );

export interface ResolveReviewRefundInput {
  action: "cancel" | "confirm_succeeded";
  reason: string;
  otp?: string;
  step_up_token?: string;
}

export const resolveReviewRefund = (
  paymentId: string,
  refundId: string,
  input: ResolveReviewRefundInput
): Promise<{ message: string; refund: GatewayRefund }> =>
  apiFetch<{ message: string; refund: GatewayRefund }>(
    `/owner/payments/${encodeURIComponent(paymentId)}/refunds/${encodeURIComponent(refundId)}/resolve-review`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );

