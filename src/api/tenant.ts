import { apiFetch, apiFetchBlob, unwrapList } from "./client";
import type {
  AadhaarPreview,
  Due,
  Payment,
  PaymentOption,
  ReceiptStatus,
  ReconciliationStatus,
  TenantMeResponse,
} from "@pg/types";

export const getMyProfile = (): Promise<TenantMeResponse> =>
  apiFetch<TenantMeResponse>("/tenant/me");

export const getMyDues = async (): Promise<Due[]> => {
  const data = await apiFetch<{ dues: Due[] }>("/tenant/dues");
  return unwrapList(data, "dues");
};

export const getTenantDueOptions = async (): Promise<PaymentOption[]> => {
  const data = await apiFetch<{ options: PaymentOption[] }>("/tenant/dues/options");
  return unwrapList(data, "options");
};

export const getMyPayments = async (): Promise<Payment[]> => {
  const data = await apiFetch<{ payments: Payment[] }>("/tenant/payments");
  return unwrapList(data, "payments");
};

export type { ReceiptStatus, ReconciliationStatus };

export interface PaymentReceipt {
  payment_id: string;
  due_id: string;
  tenant_id: string;
  property_id: string;
  amount_paise: number;
  refunded_amount_paise?: number;
  pending_refund_amount_paise?: number;
  net_amount_paise?: number;
  receipt_status?: ReceiptStatus;
  reconciliation_status?: ReconciliationStatus;
  matched_at: string;
  matched_by: string;
  upi_txn_id?: string | null;
  provider?: string;
  cf_payment_id?: string;
  provider_payment_id?: string;
  bank_reference?: string;
}

export const getPaymentReceipt = async (paymentId: string): Promise<PaymentReceipt> => {
  const data = await apiFetch<{ receipt: PaymentReceipt }>(
    `/tenant/payments/${encodeURIComponent(paymentId)}/receipt`
  );
  return data.receipt;
};

export const getMyDueQR = (dueId: string): Promise<Blob> =>
  apiFetchBlob(`/tenant/dues/${dueId}/qr`);

export const submitUtrReport = (
  dueId: string,
  upiTxnId: string,
  image?: File
): Promise<unknown> => {
  if (image) {
    const fd = new FormData();
    fd.append("upi_txn_id", upiTxnId);
    fd.append("image", image);
    return apiFetch(`/tenant/dues/${dueId}/reports`, { method: "POST", body: fd });
  }
  return apiFetch(`/tenant/dues/${dueId}/reports`, {
    method: "POST",
    body: JSON.stringify({ upi_txn_id: upiTxnId }),
  });
};

export interface AadhaarPayload {
  consent: boolean;
  qr_payload?: string;
  uid_last4?: string;
  confirm?: boolean;
  name?: string;
  dob?: string;
  gender?: string;
  channel?: string;
}

export const submitAadhaar = (body: AadhaarPayload): Promise<AadhaarPreview & { aadhaar_last4?: string }> =>
  apiFetch("/tenant/aadhaar", { method: "POST", body: JSON.stringify(body) });
