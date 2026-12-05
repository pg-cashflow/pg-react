import { apiFetch, apiFetchBlob, unwrapList } from "./client";
import type {
  PayoutPayee,
  PayoutBatch,
  PayoutItem,
  PayoutExceptionItem,
  ReconcilePlatformPayoutItemInput,
  ApprovePayoutBatchInput,
  RequestPayoutBatchOTPResponse,
  PayeeType,
  TenantDeparture,
} from "@pg/types";

export interface CreatePayeeInput {
  tenant_id?: string;
  payee_type: PayeeType;
  name: string;
  phone?: string;
  account_number?: string;
  ifsc?: string;
  bank_name?: string;
  upi_vpa?: string;
}

export const listPayees = async (): Promise<PayoutPayee[]> => {
  const data = await apiFetch<{ payees: PayoutPayee[] }>("/owner/payouts/payees");
  return unwrapList(data, "payees");
};

export const createPayee = async (input: CreatePayeeInput): Promise<PayoutPayee> => {
  const data = await apiFetch<{ payee: PayoutPayee }>("/owner/payouts/payees", {
    method: "POST",
    body: JSON.stringify(input),
  });
  return data.payee;
};

export const verifyPayee = async (payeeId: string): Promise<PayoutPayee> => {
  const data = await apiFetch<{ payee: PayoutPayee }>(`/owner/payouts/payees/${payeeId}/verify`, {
    method: "POST",
    body: "{}",
  });
  return data.payee;
};

export const verifyPayeeProvider = async (payeeId: string): Promise<PayoutPayee> => {
  const data = await apiFetch<{ payee: PayoutPayee }>(`/owner/payouts/payees/${payeeId}/verify-provider`, {
    method: "POST",
    body: "{}",
  });
  return data.payee;
};

export interface UnbatchedPayoutItemsPage {
  items: PayoutItem[];
  limit: number;
  total_count: number;
  has_more: boolean;
  next_cursor?: string | null;
  next_cursor_id?: string | null;
}

export const listUnbatchedPayoutItemsPage = async (params?: {
  cursor?: string;
  cursorId?: string;
  limit?: number;
}): Promise<UnbatchedPayoutItemsPage> => {
  const sp = new URLSearchParams();
  if (params?.cursor) sp.set("cursor", params.cursor);
  if (params?.cursorId) sp.set("cursor_id", params.cursorId);
  if (params?.limit) sp.set("limit", String(params.limit));
  const qs = sp.toString();
  const data = await apiFetch<Partial<UnbatchedPayoutItemsPage>>(
    `/owner/payouts/items/unbatched${qs ? `?${qs}` : ""}`
  );
  const items = unwrapList(data as { items: PayoutItem[] }, "items");
  return {
    items,
    limit: typeof data.limit === "number" ? data.limit : params?.limit ?? 50,
    total_count: typeof data.total_count === "number" ? data.total_count : items.length,
    has_more: Boolean(data.has_more),
    next_cursor: data.next_cursor ?? null,
    next_cursor_id: data.next_cursor_id ?? null,
  };
};

export const listUnbatchedPayoutItems = async (): Promise<PayoutItem[]> => {
  const page = await listUnbatchedPayoutItemsPage();
  return page.items;
};

export const listPayoutBatches = async (): Promise<PayoutBatch[]> => {
  const data = await apiFetch<{ batches: PayoutBatch[] }>("/owner/payouts/batches");
  return unwrapList(data, "batches");
};

export const getPayoutBatch = async (
  batchId: string
): Promise<{ batch: PayoutBatch; items: PayoutItem[] }> => {
  return apiFetch<{ batch: PayoutBatch; items: PayoutItem[] }>(`/owner/payouts/batches/${batchId}`);
};

export const createPayoutBatch = async (notes?: string): Promise<{ batch: PayoutBatch; items: PayoutItem[] }> => {
  return apiFetch<{ batch: PayoutBatch; items: PayoutItem[] }>("/owner/payouts/batches", {
    method: "POST",
    body: JSON.stringify({ notes }),
  });
};

export const requestPayoutBatchOTP = async (
  batchId: string
): Promise<RequestPayoutBatchOTPResponse> => {
  return apiFetch<RequestPayoutBatchOTPResponse>(
    `/owner/payouts/batches/${batchId}/approve/request-otp`,
    {
      method: "POST",
      body: "{}",
    }
  );
};

export const approvePayoutBatch = async (
  batchId: string,
  input: ApprovePayoutBatchInput
): Promise<{ batch: PayoutBatch; approval_mode: string }> => {
  return apiFetch<{ batch: PayoutBatch; approval_mode: string }>(
    `/owner/payouts/batches/${batchId}/approve`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export const dispatchPayoutBatch = async (
  batchId: string
): Promise<{ batch: PayoutBatch; items: PayoutItem[] }> => {
  return apiFetch<{ batch: PayoutBatch; items: PayoutItem[] }>(
    `/owner/payouts/batches/${batchId}/dispatch`,
    {
      method: "POST",
      body: "{}",
    }
  );
};

export const exportPayoutBatchCSV = async (batchId: string): Promise<Blob> => {
  return apiFetchBlob(`/owner/payouts/batches/${batchId}/export`);
};

export interface CreateDepartureInput {
  planned_vacate_date: string;
  deposit_amount_paise?: number;
  notes?: string;
}

export const createTenantDeparture = async (
  tenantId: string,
  input: CreateDepartureInput
): Promise<{ departure: TenantDeparture }> => {
  return apiFetch<{ departure: TenantDeparture }>(
    `/owner/tenants/${tenantId}/departures`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export interface SettleDepartureInput {
  actual_vacate_date: string;
  prorated_rent_paise?: number;
  payee_id?: string;
  settlement_mode?: "payout" | "offline_cash";
  notes?: string;
}

export interface SettleDepartureResponse {
  departure: TenantDeparture;
  payout_item?: PayoutItem | null;
  outstanding_dues_netted_paise?: number;
  unused_rent_refund_paise?: number;
  prorated_rent_owed_paise?: number;
  deductions_paise?: number;
  net_refund_paise: number;
  receivable_balance_paise?: number;
}

export const settleDeparture = async (
  departureId: string,
  input: SettleDepartureInput
): Promise<SettleDepartureResponse> => {
  return apiFetch<SettleDepartureResponse>(
    `/owner/departures/${departureId}/settle`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export interface DisburseCashInput {
  receipt_ref: string;
  notes?: string;
  otp?: string;
  firebase_id_token?: string;
  reauth_confirmation?: string;
}

export const disburseDepartureCash = async (
  departureId: string,
  input: DisburseCashInput
): Promise<{ departure: TenantDeparture }> => {
  return apiFetch<{ departure: TenantDeparture }>(
    `/owner/departures/${departureId}/disburse-cash`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};

export const listPlatformPayoutExceptions = async (
  limit = 50,
  offset = 0
): Promise<PayoutExceptionItem[]> => {
  const data = await apiFetch<{ exceptions: PayoutExceptionItem[] }>(
    `/platform/payouts/exceptions?limit=${limit}&offset=${offset}`
  );
  return unwrapList(data, "exceptions");
};

export const listPlatformPayoutBatches = async (
  status?: string,
  limit = 50,
  offset = 0
): Promise<PayoutBatch[]> => {
  const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (status) query.set("status", status);
  const data = await apiFetch<{ batches: PayoutBatch[] }>(
    `/platform/payouts/batches?${query.toString()}`
  );
  return unwrapList(data, "batches");
};

export const getPlatformPayoutBatch = async (
  batchId: string
): Promise<{ batch: PayoutBatch; items: PayoutItem[] }> => {
  return apiFetch<{ batch: PayoutBatch; items: PayoutItem[] }>(
    `/platform/payouts/batches/${batchId}`
  );
};

export const reconcilePlatformPayoutItem = async (
  itemId: string,
  input: ReconcilePlatformPayoutItemInput
): Promise<{ item: PayoutItem }> => {
  return apiFetch<{ item: PayoutItem }>(
    `/platform/payouts/items/${itemId}/reconcile`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
};
