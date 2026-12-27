import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getTenants,
  updateTenant,
  giveNotice,
  vacateTenant,
  attachPhone,
  prorateTenant,
  getTenantIdPhotoBlob,
  type UpdateTenantPayload,
} from "@/api/tenants";
import { useVirtualizer } from "@tanstack/react-virtual";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { QueryState } from "@/components/shared/QueryState";
import { Dialog } from "@/components/shared/Dialog";
import { formatPaise, rupeesToPaise, paiseToRupeeInput, localDateInputValue, formatDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Search, Loader2, Phone, ShieldCheck, Clock, AlertTriangle } from "lucide-react";
import { getOwnerTenantKYC } from "@/api/kyc";
import { createTenantDeparture, settleDeparture, disburseDepartureCash } from "@/api/payouts";
import type { Tenant } from "@pg/types";
import { useLocale } from "@/i18n";

const IdPhotoPreview: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useLocale();
  const [url, setUrl] = useState<string | null>(null);
  React.useEffect(() => {
    let active = true;
    let createdUrl: string | null = null;
    getTenantIdPhotoBlob(tenantId)
      .then((blob) => {
        if (!active) return;
        createdUrl = URL.createObjectURL(blob);
        setUrl(createdUrl);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [tenantId]);
  if (!url) return <p className="text-ink-muted">{t("owner.tenants.idPhotoOnFile")}</p>;
  return <img src={url} alt="ID photo" className="mt-2 max-h-40 rounded-lg object-contain bg-surface" />;
};

const TenantKYCStatusBadge: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useLocale();
  const { data: kyc, isLoading } = useQuery({
    queryKey: QUERY_KEYS.ownerTenantKYC(tenantId),
    queryFn: () => getOwnerTenantKYC(tenantId),
    staleTime: 60000,
  });

  if (isLoading) return <span className="text-ink-faint text-xs">{t("owner.tenants.checkingKYC")}</span>;
  if (!kyc || !kyc.status) return <span className="text-ink-faint text-xs">{t("owner.tenants.unverified")}</span>;

  if (kyc.status === "verified") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
        <ShieldCheck className="w-3.5 h-3.5" />
        {t("owner.tenants.verified", { details: kyc.masked_uid ? `(**** ${kyc.masked_uid})` : "" })}
      </span>
    );
  }
  if (kyc.status === "pending_manual_review") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-warning">
        <Clock className="w-3.5 h-3.5" />
        {t("owner.tenants.pendingReview")}
      </span>
    );
  }
  if (kyc.status === "rejected") {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-danger">
        <AlertTriangle className="w-3.5 h-3.5" />
        {t("owner.tenants.rejected")}
      </span>
    );
  }
  return <span className="text-ink-faint text-xs capitalize">{kyc.status}</span>;
};

export const TenantsView: React.FC = () => {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState(() => new URLSearchParams(window.location.search).get("q") ?? "");
  const [selected, setSelected] = useState<Tenant | null>(null);
  const [editName, setEditName] = useState("");
  const [editRoom, setEditRoom] = useState("");
  const [editRent, setEditRent] = useState("");
  const [editDue, setEditDue] = useState(1);
  const [phone, setPhone] = useState("");
  const [vacateDate, setVacateDate] = useState(localDateInputValue());
  const [settlementMode, setSettlementMode] = useState<"payout" | "offline_cash">("payout");
  const [departureId, setDepartureId] = useState<string | null>(null);
  const [settledNetRefundPaise, setSettledNetRefundPaise] = useState<number | null>(null);
  const [cashReceiptRef, setCashReceiptRef] = useState("");
  const [cashOtp, setCashOtp] = useState("");
  const [departureBusy, setDepartureBusy] = useState(false);
  const [departureNotice, setDepartureNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ title: string; description: string; run: () => void } | null>(null);

  const { data: tenants = [], isLoading, isError, error: qErr, refetch } = useQuery({
    queryKey: QUERY_KEYS.tenants,
    queryFn: getTenants,
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenants });

  const open = (t: Tenant) => {
    setSelected(t);
    setEditName(t.name);
    setEditRoom(t.room_number || "");
    setEditRent(paiseToRupeeInput(t.rent_amount));
    setEditDue(t.due_day ?? 5);
    setPhone("");
    setDepartureId(null);
    setSettledNetRefundPaise(null);
    setCashReceiptRef("");
    setCashOtp("");
    setDepartureNotice(null);
    setError(null);
  };

  const patchMutation = useMutation({
    mutationFn: (payload: UpdateTenantPayload) => updateTenant(selected!.id, payload),
    onSuccess: invalidate,
    onError: (err: Error) => setError(err.message),
  });

  const filteredTenants = tenants.filter(
    (t) =>
      t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (t.room_number && t.room_number.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (t.phone && t.phone.includes(searchTerm))
  );

  const parentRef = React.useRef<HTMLDivElement>(null);
  const rowVirtualizer = useVirtualizer({
    count: filteredTenants.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 57,
    overscan: 5,
  });
  const virtualItems = rowVirtualizer.getVirtualItems();
  const paddingTop = virtualItems.length > 0 ? virtualItems[0]?.start || 0 : 0;
  const paddingBottom = virtualItems.length > 0
    ? rowVirtualizer.getTotalSize() - (virtualItems[virtualItems.length - 1]?.end || 0)
    : 0;

  return (
    <div className="space-y-6">
      <p className="text-xs text-ink-muted">{t("owner.tenants.subtitle")}</p>
      <div className="relative max-w-md">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          type="text"
          placeholder={t("owner.tenants.searchPlaceholder")}
          aria-label={t("owner.tenants.searchPlaceholder")}
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2 bg-surface border border-border-control rounded-xl text-ink placeholder:text-ink-muted text-sm"
        />
      </div>

      <div className="bg-surface border border-hairline rounded-2xl overflow-hidden">
        <QueryState
          isLoading={isLoading}
          isError={isError}
          error={qErr as Error | null}
          isEmpty={!isLoading && filteredTenants.length === 0}
          onRetry={() => refetch()}
        >
          <div ref={parentRef} className="overflow-x-auto max-h-[70vh] overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-bg text-ink-muted text-xs font-semibold uppercase border-b border-hairline sticky top-0 z-10">
                <tr>
                  <th className="px-6 py-3.5">{t("owner.tenants.colName")}</th>
                  <th className="px-6 py-3.5">{t("owner.tenants.colPhone")}</th>
                  <th className="px-6 py-3.5">{t("owner.tenants.colRoom")}</th>
                  <th className="px-6 py-3.5">{t("owner.tenants.colRent")}</th>
                  <th className="px-6 py-3.5">{t("owner.tenants.colDueDay")}</th>
                  <th className="px-6 py-3.5">{t("owner.tenants.colStatus")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline text-ink">
                {paddingTop > 0 && (
                  <tr>
                    <td style={{ height: `${paddingTop}px` }} colSpan={6} />
                  </tr>
                )}
                {virtualItems.map((virtualRow) => {
                  const tItem = filteredTenants[virtualRow.index];
                  if (!tItem) return null;
                  return (
                    <tr
                      key={tItem.id}
                      ref={rowVirtualizer.measureElement}
                      data-index={virtualRow.index}
                      tabIndex={0}
                      aria-label={tItem.name}
                      className="hover:bg-accent-tint cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
                      onClick={() => open(tItem)}
                      onKeyDown={(e) => {
                        if (e.target !== e.currentTarget) return;
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          open(tItem);
                        }
                      }}
                    >
                      <td className="px-6 py-4 font-medium">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            open(tItem);
                          }}
                          className="text-left font-medium text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
                        >
                          {tItem.name}
                        </button>
                      </td>
                      <td className="px-6 py-4 font-mono text-xs">{tItem.phone || t("owner.tenants.cashOnly")}</td>
                      <td className="px-6 py-4">{tItem.room_number || "—"}</td>
                      <td className="px-6 py-4">{formatPaise(tItem.rent_amount)}</td>
                      <td className="px-6 py-4">{tItem.due_day != null ? t("owner.tenants.dayPrefix", { day: tItem.due_day }) : "—"}</td>
                      <td className="px-6 py-4 text-xs">
                        {tItem.status === "active" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-semibold bg-success-tint text-success border border-success/20">
                            {t("common.active")}
                          </span>
                        ) : tItem.status === "pending_allocation" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-semibold bg-warning-tint text-warning border border-warning/20">
                            {t("owner.tenants.awaitingRoom")}
                          </span>
                        ) : tItem.status === "vacated" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-medium bg-hairline/30 text-ink-muted border border-hairline">
                            {t("common.vacated")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-medium bg-bg text-ink border border-hairline capitalize">
                            {tItem.status}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {paddingBottom > 0 && (
                  <tr>
                    <td style={{ height: `${paddingBottom}px` }} colSpan={6} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </QueryState>
      </div>

      <Dialog
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name ?? ""}
        size="lg"
        busy={patchMutation.isPending || departureBusy}
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              {selected.status === "active" ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-semibold bg-success-tint text-success border border-success/20">
                  Active
                </span>
              ) : selected.status === "pending_allocation" ? (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-semibold bg-warning-tint text-warning border border-warning/20">
                  Awaiting Room
                </span>
              ) : (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full t-micro font-medium bg-hairline/30 text-ink-muted border border-hairline capitalize">
                  {selected.status}
                </span>
              )}
            </div>
            {error && <p role="alert" className="t-caption text-danger">{error}</p>}
            <div className="text-xs text-ink-muted space-y-1 rounded-xl bg-bg p-3">
              {selected.parent_name && <p>Parent: {selected.parent_name}</p>}
              {selected.emergency_phone && (
                <p className="font-mono">Emergency: {selected.emergency_phone}</p>
              )}
              {selected.permanent_address && <p>Home: {selected.permanent_address}</p>}
              {selected.current_address && <p>Current: {selected.current_address}</p>}
              {selected.joined_on && <p>Joined: {formatDate(selected.joined_on)}</p>}
              <div className="flex items-center gap-2 pt-1 border-t border-hairline/60">
                <span className="text-ink-faint">{t("owner.tenants.kycStatusLabel")}</span>
                <TenantKYCStatusBadge tenantId={selected.id} />
              </div>
              {selected.has_id_photo && (
                <IdPhotoPreview tenantId={selected.id} />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="edit-tenant-name" className="block text-xs font-medium text-ink-muted">Tenant name</label> {/* lint-allow-i18n */}
                <input id="edit-tenant-name" value={editName} onChange={(e) => setEditName(e.target.value)} aria-label="Tenant name" className="w-full px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-tenant-room" className="block text-xs font-medium text-ink-muted">Room</label> {/* lint-allow-i18n */}
                <input id="edit-tenant-room" value={editRoom} onChange={(e) => setEditRoom(e.target.value)} placeholder="Room" aria-label="Room number" className="w-full px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-tenant-rent" className="block text-xs font-medium text-ink-muted">Monthly rent</label> {/* lint-allow-i18n */}
                <input id="edit-tenant-rent" value={editRent} onChange={(e) => setEditRent(e.target.value)} type="number" aria-label="Monthly rent" className="w-full px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-tenant-due" className="block text-xs font-medium text-ink-muted">Due day</label> {/* lint-allow-i18n */}
                <input id="edit-tenant-due" value={editDue} onChange={(e) => setEditDue(Number(e.target.value))} type="number" min={1} max={28} aria-label="Due day of month" className="w-full px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
              </div>
            </div>
            <button
              disabled={patchMutation.isPending}
              onClick={() =>
                patchMutation.mutate({
                  name: editName.trim(),
                  room_number: editRoom.trim() || undefined,
                  rent_amount: rupeesToPaise(editRent),
                  due_day: editDue,
                })
              }
              className="px-4 py-2 rounded-xl bg-accent text-accent-contrast text-sm font-semibold"
            >
              {patchMutation.isPending && <Loader2 className="w-4 h-4 animate-spin inline mr-1" />}
              Save changes
            </button>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() =>
                  setConfirm({
                    title: "Record notice?",
                    description: "Notice given today will start the notice period for this tenant.",
                    run: () => giveNotice(selected.id).then(invalidate).catch((e: Error) => setError(e.message)),
                  })
                }
                className="px-3 py-2 rounded-xl bg-surface text-sm text-ink"
              >
                Give notice
              </button>
              <button
                onClick={() =>
                  setConfirm({
                    title: "Vacate this tenant?",
                    description: "Access is revoked. This cannot be undone from the app.",
                    run: () =>
                      vacateTenant(selected.id)
                        .then(() => {
                          invalidate();
                          setSelected(null);
                        })
                        .catch((e: Error) => setError(e.message)),
                  })
                }
                className="px-3 py-2 rounded-xl bg-danger-tint text-danger text-sm"
              >
                Vacate
              </button>
            </div>

            {!selected.phone && (
              <div className="space-y-1">
                <label htmlFor="attach-tenant-phone" className="block text-xs font-medium text-ink-muted">Tenant phone number</label> {/* lint-allow-i18n */}
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Phone className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
                    <input id="attach-tenant-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91…" aria-label="Tenant phone number" className="w-full pl-9 px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
                  </div>
                  <button
                    onClick={() =>
                      attachPhone(selected.id, phone.trim())
                        .then(invalidate)
                        .catch((e: Error) => setError(e.message))
                    }
                    className="px-3 py-2 rounded-xl bg-surface text-sm"
                  >
                    Attach phone
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="tenant-vacate-date" className="block text-xs font-medium text-ink-muted">Vacate date</label> {/* lint-allow-i18n */}
              <div className="flex gap-2 items-center">
                <input id="tenant-vacate-date" type="date" value={vacateDate} onChange={(e) => setVacateDate(e.target.value)} aria-label="Vacate date" className="px-3 py-2 bg-surface border border-border-control rounded-xl text-sm text-ink" /> {/* lint-allow-i18n */}
                <button
                  onClick={() =>
                    prorateTenant(selected.id, new Date(vacateDate).toISOString())
                      .then(invalidate)
                      .catch((e: Error) => setError(e.message))
                  }
                  className="px-3 py-2 rounded-xl bg-surface text-sm"
                >
                  Prorate
                </button>
              </div>
            </div>

            <div className="pt-3 border-t border-hairline space-y-2">
              <div className="text-xs font-semibold text-ink-muted uppercase tracking-wider">
                {t("owner.departure.sectionTitle")}
              </div>
              <div className="flex flex-wrap gap-2 items-center">
                <select
                  value={settlementMode}
                  onChange={(e) => setSettlementMode(e.target.value as "payout" | "offline_cash")}
                  aria-label={t("owner.departure.sectionTitle")}
                  className="px-3 py-2 bg-surface rounded-xl text-sm text-ink border border-hairline"
                >
                  <option value="payout">{t("owner.departure.modePayout")}</option>
                  <option value="offline_cash">{t("owner.departure.modeCash")}</option>
                </select>
                <button
                  type="button"
                  disabled={departureBusy}
                  onClick={async () => {
                    setDepartureBusy(true);
                    setError(null);
                    setDepartureNotice(null);
                    try {
                      let depId = departureId;
                      if (!depId) {
                        const created = await createTenantDeparture(selected.id, {
                          planned_vacate_date: vacateDate,
                        });
                        depId = created.departure.id;
                        setDepartureId(depId);
                      }
                      const res = await settleDeparture(depId, {
                        actual_vacate_date: vacateDate,
                        settlement_mode: settlementMode,
                      });
                      setSettledNetRefundPaise(res.net_refund_paise);
                      if (res.net_refund_paise <= 0) {
                        setDepartureNotice(t("owner.departure.settledNoRefund"));
                      } else if (settlementMode === "payout") {
                        setDepartureNotice(
                          t("owner.departure.routedToPayout", { amount: formatPaise(res.net_refund_paise) })
                        );
                      } else {
                        setDepartureNotice(
                          t("owner.departure.cashReady", { amount: formatPaise(res.net_refund_paise) })
                        );
                      }
                      invalidate();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : t("common.error"));
                    } finally {
                      setDepartureBusy(false);
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-accent text-accent-contrast text-sm font-medium disabled:opacity-50"
                >
                  {departureBusy ? t("owner.departure.settling") : t("owner.departure.settleBtn")}
                </button>
              </div>

              {departureNotice && (
                <p className="text-xs text-ink-muted bg-surface rounded-lg px-3 py-2 border border-hairline">
                  {departureNotice}
                </p>
              )}

              {departureId && settlementMode === "offline_cash" && (settledNetRefundPaise ?? 0) > 0 && (
                <div className="flex flex-wrap gap-3 items-end">
                  <div className="flex-1 min-w-[160px] space-y-1">
                    <label htmlFor="cash-receipt-ref" className="block text-xs font-medium text-ink-muted">
                      {t("owner.departure.receiptPlaceholder")}
                    </label>
                    <input
                      id="cash-receipt-ref"
                      type="text"
                      value={cashReceiptRef}
                      onChange={(e) => setCashReceiptRef(e.target.value)}
                      placeholder={t("owner.departure.receiptPlaceholder")}
                      aria-label={t("owner.departure.receiptPlaceholder")}
                      className="w-full px-3 py-2 bg-surface rounded-xl text-sm text-ink border border-border-control"
                    />
                  </div>
                  <div className="w-40 space-y-1">
                    <label htmlFor="cash-otp" className="block text-xs font-medium text-ink-muted">
                      {t("owner.departure.otpPlaceholder")}
                    </label>
                    <input
                      id="cash-otp"
                      type="text"
                      value={cashOtp}
                      onChange={(e) => setCashOtp(e.target.value)}
                      placeholder={t("owner.departure.otpPlaceholder")}
                      aria-label={t("owner.departure.otpPlaceholder")}
                      className="w-full px-3 py-2 bg-surface rounded-xl text-sm text-ink border border-border-control"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={departureBusy || !cashReceiptRef.trim()}
                    onClick={async () => {
                      setDepartureBusy(true);
                      setError(null);
                      try {
                        await disburseDepartureCash(departureId, {
                          receipt_ref: cashReceiptRef.trim(),
                          otp: cashOtp.trim() || undefined,
                        });
                        setDepartureNotice(t("owner.departure.disbursedSuccess"));
                        setSettledNetRefundPaise(0);
                        invalidate();
                      } catch (err) {
                        setError(err instanceof Error ? err.message : t("common.error"));
                      } finally {
                        setDepartureBusy(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-success-tint text-success text-sm font-medium disabled:opacity-50"
                  >
                    {departureBusy ? t("owner.departure.disbursing") : t("owner.departure.disburseBtn")}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </Dialog>
      <ConfirmDialog
        open={!!confirm}
        title={confirm?.title ?? ""}
        description={confirm?.description ?? ""}
        danger
        onCancel={() => setConfirm(null)}
        onConfirm={() => {
          confirm?.run();
          setConfirm(null);
        }}
      />
    </div>
  );
};
