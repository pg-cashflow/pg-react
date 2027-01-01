/** All monetary values are paise (integer). Never divide unless displaying. */
export type Paise = number;

export type DueStatus = "pending" | "partial" | "paid" | "waived";
export type DueKind = "rent" | "deposit" | "electricity" | "water";
export type MatchedBy = "due_code" | "amount_date_window" | "manual" | "cash" | "cashfree";
export type UserRole = "owner" | "tenant" | "manager" | "platform_ops";
export type TenantStatus = "pending_allocation" | "active" | "vacated";
export type ContactMode = "self_service" | "cash_only";
export type JoinStatus = "pending" | "approved" | "rejected";
export type PaymentReportStatus = "pending_review" | "confirmed" | "rejected";
export type PaymentMode = "manual" | "cashfree";

export type SupportedLocale = "en-IN" | "te-IN" | "ta-IN" | "kn-IN";
export type SupportedTheme = "system" | "light" | "dark";

export const ERROR_CODES = [
  "auth.missingToken",
  "auth.invalidToken",
  "auth.accessRevoked",
  "auth.profileIncomplete",
  "auth.forbidden",
  "auth.capabilityDenied",
  "auth.alreadyActivated",
  "auth.invalidOtp",
  "auth.otpExpired",
  "auth.otpLocked",
  "auth.rateLimited",
  "auth.noAccount",
  "auth.invalidInvite",
  "auth.firebaseNotConfigured",
  "auth.emailNotVerified",
  "auth.invalidFirebaseToken",
  "auth.unauthorized",
  "auth.noPropertyScope",
  "auth.noDeliveryChannel",
  "auth.endpointDisabled",
  "auth.identityMergeRequired",
  "auth.identityAlreadyLinked",
  "auth.mfaRequired",
  "auth.mfaInvalid",
  "auth.mfaLocked",
  "auth.mfaAlreadyEnrolled",
  "join.invalidInvite",
  "join.noPendingRequest",
  "join.notFound",
  "join.alreadyOnboarded",
  "join.alreadyActive",
  "join.nameRequired",
  "join.consentRequired",
  "join.photoRequired",
  "join.profileIncomplete",
  "join.requestNotPending",
  "join.notAwaitingAssignment",
  "slot.roomFull",
  "onboarding.roomMasterMissing",
  "onboarding.settingsInvalid",
  "slot.inviteNotOpen",
  "waitlist.disabled",
  "waitlist.roomOpen",
  "waitlist.duplicate",
  "slot.boundPhoneMismatch",
  "payment.duplicateTxn",
  "payment.cashPartialNotAllowed",
  "payment.dueNotOpen",
  "payment.noDepositDue",
  "payment.emptyTxnId",
  "payment.ambiguousMatch",
  "payment.noMatch",
  "payment.invalidAmount",
  "payment.refundShortfall",
  "payment.refundExceedsBalance",
  "payment.refundInFlight",
  "payment.refundNotEligible",
  "payment.checkoutPending",
  "payment.checkoutExpired",
  "payment.bulkInvalidRequest",
  "payment.bulkInvalidDueCount",
  "payment.bulkInvalidDueID",
  "payment.bulkDuplicateDue",
  "payment.bulkInvalidDueSelection",
  "payment.bulkBatchNotFound",
  "payment.bulkStalePreview",
  "payment.bulkGatewayIntentInFlight",
  "payment.bulkIdempotencyConflict",
  "payment.bulkBatchAlreadyConfirmed",
  "payment.bulkPreviewExpired",
  "finance.duplicateRequest",
  "finance.idempotencyRequired",
  "finance.invalidAmount",
  "finance.invalidKind",
  "finance.overpay",
  "finance.expenseNotPayable",
  "finance.policyExceeded",
  "finance.approvalRequired",
  "finance.periodNotCloseable",
  "finance.periodNotReopenable",
  "finance.periodClosed",
  "finance.notFound",
  "finance.forbidden",
  "finance.disabled",
  "finance.expenseNotVoidable",
  "finance.expenseStateChanged",
  "finance.reasonRequired",
  "finance.dateOutOfRange",
  "finance.invalidSettings",
  "request.invalidBody",
  "request.invalidId",
  "request.notFound",
  "request.dueDayInvalid",
  "request.imageTooLarge",
  "request.imageReadFailed",
  "preferences.localeRequired",
  "preferences.invalidLocale",
  "preferences.invalidTheme",
  "preferences.noFields",
  "push.endpointInvalid",
  "push.endpointConflict",
  "payment.refundReasonLength",
  "payment.refundReasonCharacters",
  "payment.refundManagerLimitExceeded",
  "payment.refundMakerCannotApprove",
  "payment.refundDuplicateApprover",
  "payment.refundStaleApproval",
  "payment.refundDualControlRequired",
  "payment.bankAccountInvalid",
  "payment.bankNameMismatch",
  "payment.bankVerifierUnavailable",
  "payment.refundCancellationUnsupported",
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];


export interface LocaleMetadata {
  code: SupportedLocale;
  name: string;
  native_name: string;
}

export interface LocalesResponse {
  locales: LocaleMetadata[];
  default_locale: SupportedLocale;
}

export interface PreferencesResponse {
  locale: SupportedLocale;
  has_saved_preference: boolean;
  theme: SupportedTheme | null;
  has_saved_theme: boolean;
}

export interface User {
  id: string;
  phone: string;
  role: UserRole;
  tenant_id?: string;
  property_id?: string;
  locale?: string;
  has_saved_preference?: boolean;
  theme?: SupportedTheme | null;
  has_saved_theme?: boolean;
  created_at?: string;
  last_login_at?: string;
}

export interface Property {
  id: string;
  name: string;
  address?: string;
  owner_phone: string;
  owner_name: string;
  owner_email: string;
  invite_code?: string;
  payment_mode?: PaymentMode;
  created_at: string;
}

export interface Tenant {
  id: string;
  property_id: string;
  name: string;
  phone?: string;
  room_number?: string;
  aadhaar_last4?: string;
  rent_amount: Paise;
  due_day?: number | null;
  notice_period_days: number;
  notice_given_at?: string;
  credit_balance_paise: Paise;
  status: TenantStatus;
  contact_mode: ContactMode;
  permanent_address?: string;
  current_address?: string;
  parent_name?: string;
  emergency_phone?: string;
  joined_on?: string;
  has_id_photo?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Due {
  id: string;
  due_code: string;
  tenant_id: string;
  property_id: string;
  kind: DueKind;
  amount: Paise;
  original_amount: Paise;
  period_start: string;
  period_end: string;
  due_date: string;
  status: DueStatus;
  paid_at?: string;
  created_at: string;
  updated_at: string;
}

export type ReceiptStatus =
  | "paid"
  | "partially_refunded"
  | "refunded"
  | "reversed"
  | "reversal_entry";

export type ReconciliationStatus = "clear" | "pending";

export interface Payment {
  id: string;
  due_id: string;
  tenant_id: string;
  amount: Paise;
  matched_by: MatchedBy;
  provider?: string;
  upi_txn_id?: string;
  cf_payment_id?: string;
  provider_payment_id?: string;
  recorded_by?: string;
  matched_at: string;
  raw_note?: string;
  is_unapplied?: boolean;
  ui_status?: string;
  status_message?: string;
  receipt_status?: ReceiptStatus;
  reconciliation_status?: ReconciliationStatus;
  refunded_amount_paise?: Paise;
  pending_refund_amount_paise?: Paise;
  net_amount_paise?: Paise;
  created_at: string;
}

export type GatewayRefundStatus =
  | "initiated"
  | "pending"
  | "on_hold"
  | "needs_review"
  | "succeeded"
  | "failed"
  | "cancelled";

export type UnmatchedReceiptStatus = "held" | "resolving" | "resolved";

export interface UnmatchedGatewayReceipt {
  id: string;
  property_id?: string;
  payment_intent_id?: string;
  due_id?: string;
  tenant_id?: string;
  payment_id?: string;
  provider: string;
  provider_order_id: string;
  provider_payment_id: string;
  cf_payment_id?: string;
  amount_paise: Paise;
  currency: string;
  payment_method?: string;
  failure_reason: string;
  status: UnmatchedReceiptStatus;
  resolved_at?: string;
  resolved_by?: string;
  resolution_action?: string;
  resolution_refund_id?: string;
  resolution_notes?: string;
  created_at: string;
  updated_at: string;
}

export interface RefundProviderStatus {
  refund_id: string;
  payment_id: string;
  local_status: GatewayRefundStatus;
  provider_status: string;
  provider_refund_id?: string;
  refund_reference: string;
  order_id: string;
}

export interface GatewayRefund {
  id: string;
  payment_id: string;
  property_id: string;
  provider: string;
  provider_refund_id?: string;
  refund_reference?: string;
  idempotency_key?: string;
  amount_paise: Paise;
  status: GatewayRefundStatus;
  source: string;
  initiated_by?: string;
  reason: string;
  created_at: string;
  updated_at: string;
}

export interface OwnerRefundInput {
  amount_paise: Paise;
  reason: string;
  step_up_token?: string;
  otp?: string;
}

export interface ReconciliationSummary {
  period: string;
  rent_collected_paise: Paise;
  by_channel: Record<string, Paise>;
  outstanding_paise: Paise;
  credits_held_paise: Paise;
  deposits_held_paise: Paise;
  deposits_refunded_paise: Paise;
}

export interface DiscrepancyItem {
  category: string;
  amount_paise: Paise;
  note?: string;
  severity: "critical" | "warning" | "info";
}

export interface DailySettlementBalance {
  id: string;
  property_id: string;
  balance_date: string;
  gateway_gross_paise: Paise;
  gateway_net_settled_paise: Paise;
  gateway_fees_paise: Paise;
  gateway_tax_paise: Paise;
  gateway_adjustment_paise: Paise;
  gateway_in_transit_paise: Paise;
  bank_credits_paise: Paise;
  bank_debits_paise: Paise;
  ledger_bank_dr_paise: Paise;
  ledger_bank_cr_paise: Paise;
  unapplied_quarantine_paise: Paise;
  discrepancy_paise: Paise;
  is_balanced: boolean;
  discrepancies: DiscrepancyItem[];
  balanced_at?: string;
  created_at: string;
}


export interface DueTokenResponse {
  path: string;
  url: string;
  wa_me?: string;
}

export type PaymentOptionType = "oldest_1" | "oldest_2" | "all";

export interface DueSummary {
  id: string;
  due_code: string;
  due_date: string;
  amount_paise: Paise;
  kind: string;
}

export interface PaymentOption {
  option_type: PaymentOptionType;
  label: string;
  due_count: number;
  amount_paise: Paise;
  due_ids: string[];
  dues: DueSummary[];
}

export interface PayIntent {
  mode: PaymentMode;
  vpa?: string;
  upi_link?: string;
  note: string;
  due_code: string;
  amount_paise: Paise;
  due_count?: number;
  due_ids?: string[];
  qr_png_url: string;
  payable: boolean;
  availability_status?: string;
  order_id?: string;
  payment_session_id?: string;
  /** Set when property is Cashfree but backend fell back to manual. Values: "missing_phone" | "gateway_down" */
  fallback_reason?: "missing_phone" | "gateway_down";
}

export interface JoinRequest {
  id: string;
  property_id: string;
  user_id: string;
  phone: string;
  name: string;
  aadhaar_last4?: string;
  permanent_address?: string;
  current_address?: string;
  parent_name?: string;
  emergency_phone?: string;
  joined_on?: string;
  status: JoinStatus;
  tenant_id?: string;
  created_at: string;
  updated_at: string;
}

export interface InviteLookup {
  property_id: string;
  property_name: string;
  owner_name: string;
}

export type SlotInviteStatus = "open" | "consumed" | "revoked" | "expired";

export interface SlotInvite {
  id: string;
  property_id: string;
  floor_id: string;
  room_id: string;
  code: string;
  rent_paise: Paise;
  deposit_paise: Paise;
  due_day: number;
  status: SlotInviteStatus;
  terms_frozen_at: string;
  profile_schema_version?: number;
  allow_over_capacity: boolean;
  expires_at: string;
  created_at: string;
}

export interface RoomOccupancy {
  id: string;
  room_number: string;
  capacity: number;
  occupied_beds: number;
  vacant_beds: number;
  is_vacant: boolean;
  tenant_names?: string[];
}

export interface FloorOccupancy {
  floor_id: string;
  floor_number: number;
  floor_name: string;
  total_rooms: number;
  occupied_rooms: number;
  vacant_rooms: number;
  capacity_beds: number;
  occupied_beds: number;
  vacant_beds: number;
  occupancy_rate_pct: number;
  rooms: RoomOccupancy[];
}

export interface PropertyOccupancyResponse {
  property_id: string;
  capacity_beds: number;
  occupied_beds: number;
  vacant_beds: number;
  beds_at_risk: number;
  total_rooms: number;
  occupied_rooms: number;
  vacant_rooms: number;
  occupancy_rate_pct: number;
  floors: FloorOccupancy[];
}

export interface PaymentReport {
  id: string;
  due_id: string;
  tenant_id: string;
  property_id: string;
  upi_txn_id: string;
  amount: Paise;
  has_image: boolean;
  status: PaymentReportStatus;
  reported_by: string;
  reviewed_by?: string;
  reviewed_at?: string;
  note?: string;
  created_at: string;
}

export interface AadhaarPreview {
  name?: string;
  dob?: string;
  yob?: string;
  gender?: string;
  uid_last4?: string;
  verified?: boolean;
  partial?: boolean;
  needs_confirm?: boolean;
}

export type KYCStatus =
  | "pending"
  | "pending_manual_review"
  | "verified"
  | "failed"
  | "rejected"
  | "expired"
  | "revoked";

export type KYCMethod = "aadhaar_otp" | "ocr" | "qr" | "digilocker";

export interface KYCVerification {
  id: string;
  status: KYCStatus;
  method: KYCMethod;
  masked_uid?: string;
  verified_at?: string;
  expires_at?: string;
  failure_reason?: string;
  rejection_reason?: string;
  created_at: string;
  updated_at: string;
}

export interface OwnerKYCVerificationView extends KYCVerification {
  duplicate_detected?: boolean;
  is_dedupable?: boolean;
  trust_tier?: string;
  qr_status?: string;
  photo_stored?: boolean;
  name_mismatch?: boolean;
  reviewed_by?: string;
  reviewed_at?: string;
  document_url?: string;
  document_name?: string;
  tenant_name?: string;
  room_number?: string;
  tenant_id?: string;
}

export interface KYCStatusResponse {
  verification: KYCVerification | null;
  consent_active?: boolean;
  has_consent: boolean;
  has_verification?: boolean;
  consent_version?: string;
  consent_given_at?: string;
  /** Verification routes the server accepts. Absent on older servers: treat as all enabled. */
  methods?: { digilocker: boolean; upload: boolean; qr: boolean };
}

export interface Event {
  tenant_id?: string;
  property_id?: string;
  event_type: string;
  due_id?: string;
  occurred_at: string;
  payload?: Record<string, unknown>;
  created_at: string;
}

export interface AuthTokenPayload {
  sub: string;
  user_id?: string;
  role: UserRole;
  exp: number;
  tenant_id?: string;
  property_id?: string;
  mfa_required?: boolean;
  mfa_verified?: boolean;
}

export interface LoginResponse {
  token: string;
  user: User;
  mfa_required?: boolean;
  mfa_verified?: boolean;
}

export interface TenantMeResponse extends Tenant {
  active_dues: Due[];
}

export interface ImportResult {
  row_count: number;
  matched: number;
  failed: number;
}

// --- Facility Models ---
export interface Floor {
  id: string;
  property_id: string;
  floor_number: number;
  name: string;
  created_at: string;
}

export interface Room {
  id: string;
  property_id: string;
  floor_id: string;
  room_number: string;
  capacity: number;
  included_units: number;
  created_at: string;
}

// --- Gamification & Settings ---
export interface PropertyGamificationSettings {
  property_id: string;
  point_value_paise: number;
  monthly_budget_paise: number;
  earn_cap_per_tenant: number;
  rsvp_sub_cap: number;
  expiry_days: number;
  floor_bonus_threshold: number;
  electricity_tariff_paise: number;
  created_at?: string;
  updated_at?: string;
}

export interface PointRule {
  id: string;
  property_id: string;
  code: string;
  name: string;
  description: string;
  points: number;
  monthly_cap: number;
  is_rsvp: boolean;
  active: boolean;
  created_at: string;
}

export interface PointsLedgerEntry {
  id: number;
  tenant_id: string;
  property_id: string;
  rule_code: string;
  delta: number;
  ref_type?: string;
  ref_id?: string;
  expires_at?: string | null;
  created_by?: string;
  created_at: string;
}

export interface TenantStreak {
  tenant_id: string;
  property_id: string;
  on_time_months: number;
  cached_balance: number;
  last_on_time_due_id?: string;
  freezes_available: number;
  last_freeze_used_at?: string;
  updated_at: string;
}

export interface TenantPointsSummary {
  balance: number;
  expiring_soon: number;
  earliest_expiry?: string | null;
  on_time_months: number;
  freezes_left: number;
  ledger: PointsLedgerEntry[];
}

export interface RewardsCatalogItem {
  id: string;
  property_id: string;
  code: string;
  title: string;
  description: string;
  category: "cash_credit" | "food_coupon" | "perk";
  points_cost: number;
  min_tenure_months: number;
  is_active: boolean;
  metadata?: Record<string, unknown>;
  created_at: string;
  eligible?: boolean;
  reason?: string;
}

export interface Redemption {
  id: string;
  tenant_id: string;
  property_id: string;
  reward_id: string;
  points_spent: number;
  status: "completed" | "cancelled";
  applied_due_id?: string;
  coupon_code?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

// --- Daily Operations & Kitchen ---
export interface MealRSVP {
  id?: string;
  tenant_id?: string;
  property_id?: string;
  meal_date: string;
  meal_slot: "breakfast" | "lunch" | "dinner";
  attending: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface TenantMealRSVPSummary {
  date: string;
  breakfast?: MealRSVP | null;
  lunch?: MealRSVP | null;
  dinner?: MealRSVP | null;
}

export interface HeadcountReport {
  meal_date: string;
  breakfast: number;
  lunch: number;
  dinner: number;
  total: number;
}

export interface MenuPoll {
  id: string;
  property_id: string;
  month_year: string;
  title: string;
  options: Array<{ id: string; title: string; description?: string }>;
  closed_at?: string | null;
  created_at: string;
}

export interface MenuVote {
  id: string;
  poll_id: string;
  tenant_id: string;
  option_id: string;
  created_at: string;
}

// --- Inspections & Audits ---
export interface InspectionItem {
  id: string;
  inspection_id: string;
  item_key: string;
  description: string;
  passed: boolean;
  has_photo: boolean;
  notes: string;
  disputed_at?: string | null;
  dispute_note?: string | null;
  resolved_at?: string | null;
  resolved_by?: string | null;
  resolution_status: "none" | "disputed" | "upheld" | "overturned";
}

export interface Inspection {
  id: string;
  property_id: string;
  room_id?: string | null;
  floor_id?: string | null;
  inspector_user_id: string;
  inspection_type: "room" | "floor" | "common_bathroom";
  score_percent: number;
  passed: boolean;
  notes: string;
  inspected_at: string;
  created_at: string;
  items?: InspectionItem[];
}

export interface VendorInspection {
  id: string;
  property_id: string;
  inspector_user_id: string;
  vendor_name: string;
  inspection_type: string;
  score_percent: number;
  notes: string;
  has_photo: boolean;
  penalty_paise: number;
  inspected_at: string;
  created_at: string;
}

// --- Maintenance, Violations & Metering ---
export interface HazardReport {
  id: string;
  property_id: string;
  category: string;
  description: string;
  has_photo: boolean;
  status: "open" | "in_progress" | "resolved" | "rejected";
  resolved_at?: string | null;
  resolved_by?: string | null;
  points_awarded: boolean;
  created_at: string;
}

export interface Violation {
  id: string;
  tenant_id: string;
  property_id: string;
  rule_code: string;
  severity: "safety" | "lifestyle";
  step: 1 | 2 | 3;
  description: string;
  has_evidence: boolean;
  acknowledged_at?: string | null;
  created_by: string;
  created_at: string;
}

export interface MeterReading {
  id: string;
  property_id: string;
  room_id?: string | null;
  floor_id?: string | null;
  kind: "electricity" | "water";
  reading_value: number;
  reading_at: string;
  source: string;
  recorded_by: string;
  created_at: string;
}

export interface MeterReadingResult {
  reading: MeterReading;
  delta_units: number;
  billable_paise: number;
  excess_units: number;
  anomaly?: boolean;
}

export interface Referral {
  id: string;
  property_id: string;
  referrer_tenant_id: string;
  referred_tenant_id?: string | null;
  phone: string;
  name: string;
  status: "pending" | "moved_in" | "rewarded";
  points_awarded: number;
  created_at: string;
  rewarded_at?: string | null;
}

// --- M7 Money Out / Payout Models ---
export type PayeeType = "staff" | "vendor" | "tenant_deposit" | "guardian_deposit";

export type PayeeVerificationStatus =
  | "unverified"
  | "owner_attested"
  | "provider_pending"
  | "provider_verified"
  | "provider_failed";

export interface PayoutPayee {
  id: string;
  property_id: string;
  tenant_id?: string | null;
  payee_type: PayeeType;
  name: string;
  phone?: string | null;
  account_number_last4?: string | null;
  ifsc?: string | null;
  bank_name?: string | null;
  upi_vpa?: string | null;
  key_version: number;
  is_verified: boolean;
  verification_status?: PayeeVerificationStatus;
  verification_method?: string | null;
  verification_ref?: string | null;
  name_at_bank?: string | null;
  name_match_score?: number | null;
  name_match_result?: string | null;
  verified_by?: string | null;
  verified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type PayoutBatchStatus =
  | "draft"
  | "approved"
  | "processing"
  | "dispatch_unknown"
  | "completed"
  | "partially_failed"
  | "failed"
  | "cancelled";

export interface PayoutBatch {
  id: string;
  property_id: string;
  batch_number: string;
  format_type: string;
  status: PayoutBatchStatus;
  total_amount_paise: number;
  item_count: number;
  created_by: string;
  approved_by?: string | null;
  approved_at?: string | null;
  file_checksum?: string | null;
  notes?: string | null;
  dispatch_attempt_opened_at?: string | null;
  dispatch_attempt_count: number;
  dispatch_reconciliation_attempts: number;
  dispatch_last_reconciled_at?: string | null;
  dispatch_review_required_at?: string | null;
  created_at: string;
  updated_at: string;
}

export type PayoutItemStatus =
  | "pending"
  | "processing"
  | "cashfree_approval_pending"
  | "succeeded"
  | "failed"
  | "retriable_failed"
  | "rejected"
  | "reversed"
  | "cancelled";

export interface PayoutItem {
  id: string;
  batch_id?: string | null;
  payee_id: string;
  departure_id?: string | null;
  reference_number: string;
  amount_paise: number;
  purpose: string;
  period_label: string;
  status: PayoutItemStatus;
  utr?: string | null;
  settled_at?: string | null;
  failure_reason?: string | null;
  cf_transfer_id?: string | null;
  retry_of?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PayoutExceptionItem extends PayoutItem {
  property_id: string;
  property_name: string;
  payee_name: string;
  payee_type: PayeeType;
  batch_number?: string | null;
}

export interface ReconcilePlatformPayoutItemInput {
  status: "succeeded" | "failed" | "rejected" | "reversed";
  utr?: string;
  cf_transfer_id?: string;
  settled_at?: string;
  failure_reason?: string;
  notes: string;
}

export type DepartureStatus = "pending" | "inspected" | "approved" | "refunded" | "cancelled";
export type SettlementMode = "payout" | "offline_cash";

export interface TenantDeparture {
  id: string;
  tenant_id: string;
  property_id: string;
  notice_given_at: string;
  planned_vacate_date: string;
  actual_vacate_date?: string | null;
  inspected_at?: string | null;
  sla_deadline_at?: string | null;
  deposit_amount_paise: number;
  unused_rent_refund_paise: number;
  prorated_rent_owed_paise: number;
  outstanding_dues_netted_paise: number;
  deductions_paise: number;
  net_refund_paise: number;
  receivable_balance_paise: number;
  status: DepartureStatus;
  notes?: string | null;
  settlement_mode: SettlementMode;
  cash_receipt_ref?: string | null;
  cash_disbursed_at?: string | null;
  cash_disbursed_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApprovePayoutBatchInput {
  expected_item_count: number;
  expected_total_paise: number;
  otp?: string;
  firebase_id_token?: string;
  reauth_confirmation?: string;
}

export interface RequestPayoutBatchOTPResponse {
  message: string;
  channel: string;
  destination: string;
  phone: string;
}

// --- M6 Finance & Ledger Models ---

export type CapitalKind = "initial" | "additional" | "withdrawal";

export interface CapitalTransaction {
  id: string;
  property_id: string;
  owner_user_id: string;
  kind: CapitalKind;
  amount_paise: number;
  purpose?: string;
  reference: string;
  occurred_at: string;
  created_at: string;
}

export interface CreateCapitalInput {
  kind: CapitalKind;
  amount_paise: number;
  purpose: string;
}

export type ExpenseStatus = "draft" | "pending_approval" | "approved" | "paid" | "cancelled";

export interface Expense {
  id: string;
  property_id: string;
  category_code: string;
  vendor_name?: string;
  description?: string;
  amount_paise: number;
  status: ExpenseStatus;
  emergency: boolean;
  is_recurring: boolean;
  room_id?: string | null;
  created_by: string;
  created_by_role: string;
  occurred_at: string;
  created_at: string;
  paid_paise?: number;
}

export interface CreateExpenseInput {
  category_code: string;
  vendor_name?: string;
  description: string;
  amount_paise: number;
  emergency?: boolean;
  is_recurring?: boolean;
  room_id?: string | null;
  occurred_at?: string;
}

export interface ExpensePaymentInput {
  amount_paise: number;
  method: string;
}

export interface Budget {
  id: string;
  property_id: string;
  category_code: string;
  period_month: string;
  amount_paise: number;
}

export interface SaveBudgetInput {
  category_code: string;
  period_month: string;
  amount_paise: number;
}

export interface OperatingSummary {
  period_month: string;
  collections_rent_paise: number;
  operating_revenue_paise: number;
  opex_paise: number;
  ocf_paise: number;
  manager_advance_outstanding_paise: number;
  tdr_expense_paise: number;
  tdr_is_estimated: boolean;
  loyalty_issued_paise: number;
  label_collections: string;
  label_operating: string;
}

export interface ReconciliationSummary {
  period: string;
  rent_collected_paise: number;
  by_channel: Record<string, number>;
  outstanding_paise: number;
  credits_held_paise: number;
  deposits_held_paise: number;
  deposits_refunded_paise: number;
}

export interface FinanceSummaryResponse {
  period: string;
  collections: ReconciliationSummary;
  operating: OperatingSummary;
  query_keys: string[];
  invalidate_with: string[];
}

export interface TieOutItem {
  category: string;
  amount_paise: number;
  source_id?: string;
  note?: string;
  unresolved_months?: number;
}

export interface PeriodTieOut {
  id: string;
  property_id: string;
  period_month: string;
  recon_total_paise: number;
  ledger_total_paise: number;
  difference_paise: number;
  items: TieOutItem[];
  status: string;
  closed_at?: string | null;
}

export interface ReopenTieOutInput {
  period: string;
  reason: string;
  otp?: string;
  firebase_id_token?: string;
  reauth_confirmation?: string;
}

export interface StatementLine {
  section: string;
  account_code?: string;
  amount_paise: number;
  sort_order: number;
}

export interface IncomeStatementResponse {
  period: string;
  from: string;
  to: string;
  lines: StatementLine[];
}

export interface BalanceSheetResponse {
  as_of: string;
  lines: StatementLine[];
}

export interface CashFlowLine {
  section: string;
  label?: string;
  amount_paise: number;
  sort_order: number;
}

export interface CashFlowStatementResponse {
  period: string;
  from: string;
  to: string;
  lines: CashFlowLine[];
}

export interface TrialBalanceLine {
  account_code: string;
  account_class: string;
  debit_paise: number;
  credit_paise: number;
  balance_paise: number;
}

export interface TrialBalanceResponse {
  as_of: string;
  lines: TrialBalanceLine[];
}

export interface VarianceLine {
  driver: string;
  amount_paise: number;
  kind: string;
}

export interface VarianceBridge {
  period_month: string;
  budgeted_ocf_paise: number;
  actual_ocf_paise: number;
  lines: VarianceLine[];
  residual_paise: number;
}

export interface ClearingDriftReport {
  property_id: string;
  as_of: string;
  total_gross_collected_paise: number;
  total_gross_settled_paise: number;
  total_refunded_paise: number;
  net_uncleared_paise: number;
  aging_past_3_days_paise: number;
  has_drift_breach: boolean;
}

export interface DepositReserveReport {
  property_id: string;
  as_of: string;
  total_deposit_liability_paise: number;
  bank_cash_balance_paise: number;
  reserve_surplus_deficit_paise: number;
  is_deficit: boolean;
  coverage_percentage_bps: number;
}

export interface CapitalPaybackReport {
  property_id: string;
  as_of: string;
  total_invested_paise: number;
  total_withdrawn_paise: number;
  net_capital_deployed_paise: number;
  cumulative_ocf_paise: number;
  unrecovered_capital_paise: number;
  is_breakeven_achieved: boolean;
  payback_percentage_bps: number;
}

export interface ReconcilingItem {
  item_type: string;
  property_id: string;
  ref: string;
  amount_paise?: number;
  originated_on: string;
  age_days: number;
  age_bucket: string;
  category: string;
  escalation: string;
}

// --- Track M: Staff Attendance & Wages / Payroll Models ---

export type StaffProfileStatus = "active" | "inactive";

export interface StaffProfile {
  id: string;
  property_id: string;
  payee_id: string;
  name: string;
  role: string;
  phone?: string | null;
  base_monthly_wage_paise: number;
  effective_from: string;
  effective_to?: string | null;
  status: StaffProfileStatus;
  created_at: string;
  updated_at: string;
}

export type WorkingDaysBasis =
  | "calendar_days"
  | "fixed_30"
  | "working_days_excluding_sundays";

export interface LeavePolicy {
  id: string;
  property_id: string;
  monthly_free_leave_days: number;
  paid_holidays: string[];
  working_days_basis: WorkingDaysBasis;
  created_at: string;
  updated_at: string;
}

export type AttendanceStatus =
  | "present"
  | "absent"
  | "paid_leave"
  | "half_day"
  | "holiday";

export interface AttendanceRecord {
  id: string;
  property_id: string;
  staff_id: string;
  work_date: string;
  status: AttendanceStatus;
  notes?: string | null;
  recorded_by: string;
  created_at: string;
  updated_at: string;
}

export type WageCalculationStatus = "calculated" | "batched" | "cancelled";

export interface WageCalculation {
  id: string;
  property_id: string;
  staff_id: string;
  cycle_month: string;
  base_monthly_wage_paise: number;
  prorated_base_wage_paise: number;
  total_basis_days: number;
  employed_basis_days: number;
  days_present: number;
  days_paid_leave: number;
  days_holiday: number;
  days_absent: number;
  days_unrecorded: number;
  free_leave_days_allowed: number;
  excess_absent_days: number;
  per_day_rate_paise: number;
  total_deduction_paise: number;
  net_wage_paise: number;
  payout_item_id?: string | null;
  status: WageCalculationStatus;
  calculated_at: string;
  finalized_by: string;
}

export interface CreateStaffInput {
  payee_id: string;
  name: string;
  role: string;
  phone?: string;
  base_monthly_wage_paise: number;
  effective_from: string;
}

export interface UpdateStaffStatusInput {
  status: StaffProfileStatus;
  effective_to?: string;
}

export interface DailyAttendanceEntryInput {
  staff_id: string;
  status: AttendanceStatus;
  notes?: string;
}

export interface MarkDailyAttendanceInput {
  work_date: string;
  entries: DailyAttendanceEntryInput[];
}

export interface LeavePolicyUpdateInput {
  monthly_free_leave_days: number;
  paid_holidays: string[];
  working_days_basis: WorkingDaysBasis;
}

// ─── Platform Finance — Phase 3 ─────────────────────────────────────────────

export interface PlatformRefundDeadLetterItem {
  command_id: number;
  command_type: string;
  command_status: string;
  property_id: string;
  refund_id: string;
  payment_id: string;
  order_id?: string;
  cf_refund_id?: string;
  refund_reference?: string;
  x_idempotency_key: string;
  amount_paise: number;
  refund_status: string;
  refund_reason?: string;
  last_error?: string;
  attempt_count: number;
  max_attempts: number;
  fence_token: number;
  requeue_count: number;
  last_requeued_at?: string;
  last_reconciled_at?: string;
  last_reconcile_outcome?: string;
  last_provider_status?: string;
  created_at: string;
  dead_lettered_at?: string;
}

export interface PlatformRefundRecoveryAuditEntry {
  id: number;
  command_id: number;
  property_id: string;
  refund_id: string;
  actor_id: string;
  action: string;
  outcome: string;
  reason: string;
  previous_command_status: string;
  new_command_status: string;
  previous_refund_status: string;
  new_refund_status: string;
  previous_fence_token: number;
  new_fence_token: number;
  provider_status?: string;
  cf_refund_id?: string;
  refund_reference?: string;
  x_idempotency_key?: string;
  evidence_payload?: object;
  created_at: string;
}

export interface PlatformRefundDeadLetterDetail {
  item: PlatformRefundDeadLetterItem;
  refund?: GatewayRefund;
  payment?: Payment;
  audit_history: PlatformRefundRecoveryAuditEntry[];
}

export interface PlatformRefundRecoveryResult {
  inconclusive: boolean;
  outcome: string;
  item: PlatformRefundDeadLetterItem;
  audit_entry?: PlatformRefundRecoveryAuditEntry;
}

export type PayoutReconciliationCaseStatus = "pending" | "approved" | "rejected";

export interface PlatformPayoutReconciliationCase {
  id: string;
  payout_item_id: string;
  proposed_status: string;
  utr?: string;
  cf_transfer_id?: string;
  settled_at?: string;
  failure_reason?: string;
  notes: string;
  evidence_ref: string;
  evidence_hash: string;
  maker_id: string;
  checker_id?: string;
  status: PayoutReconciliationCaseStatus;
  rejection_reason?: string;
  item_snapshot?: string;
  created_at: string;
  updated_at: string;
}

export interface PayoutReconciliationCaseEvent {
  id: number;
  case_id: string;
  event_type: "proposal_created" | "approved" | "rejected" | string;
  actor_id: string;
  reason: string;
  evidence_ref?: string;
  evidence_hash?: string;
  metadata?: string;
  created_at: string;
}

export type PayoutBatchApprovalCaseStatus = "pending" | "approved" | "rejected";

export interface PlatformPayoutBatch {
  id: string;
  property_id: string;
  batch_number: string;
  format_type: string;
  status: string;
  total_amount_paise: number;
  item_count: number;
  created_by: string;
  approved_by?: string;
  approved_at?: string;
  file_checksum?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface PlatformPayoutBatchApprovalCase {
  id: string;
  payout_batch_id: string;
  property_id: string;
  maker_id: string;
  checker_id?: string;
  status: PayoutBatchApprovalCaseStatus;
  batch_snapshot?: string;
  snapshot_hash: string;
  schema_version: number;
  notes: string;
  evidence_ref: string;
  evidence_hash: string;
  rejection_reason?: string;
  created_at: string;
  reviewed_at?: string;
  updated_at: string;
}

