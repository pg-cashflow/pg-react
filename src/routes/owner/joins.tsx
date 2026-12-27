import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { activateJoin, getJoinRequests, rejectJoin } from "@/api/join";
import { getTenantIdPhotoBlob, getTenants } from "@/api/tenants";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { QueryState } from "@/components/shared/QueryState";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { Dialog } from "@/components/shared/Dialog";
import { formatDate, rupeesToPaise } from "@/lib/utils";
import type { JoinRequest } from "@pg/types";
import { useLocale } from "@/i18n";

export const JoinsView: React.FC = () => {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [active, setActive] = useState<JoinRequest | null>(null);
  const [rejectTarget, setRejectTarget] = useState<JoinRequest | null>(null);
  const [room, setRoom] = useState("");
  const [rent, setRent] = useState("");
  const [dueDay, setDueDay] = useState(5);
  const [deposit, setDeposit] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);

  React.useEffect(() => {
    return () => {
      if (photoUrl) URL.revokeObjectURL(photoUrl);
    };
  }, [photoUrl]);

  const awaitingQuery = useQuery({
    queryKey: [...QUERY_KEYS.joinRequests, "approved"],
    queryFn: () => getJoinRequests("approved"),
    refetchInterval: 15000,
  });

  const incompleteQuery = useQuery({
    queryKey: [...QUERY_KEYS.joinRequests, "pending"],
    queryFn: () => getJoinRequests("pending"),
    refetchInterval: 15000,
  });

  const tenantsQuery = useQuery({
    queryKey: QUERY_KEYS.tenants,
    queryFn: getTenants,
    refetchInterval: 15000,
  });

  const activateMutation = useMutation({
    mutationFn: () => {
      if (!active) throw new Error("No request selected");
      const rentPaise = rupeesToPaise(rent);
      if (rentPaise <= 0) throw new Error("Rent is required");
      if (dueDay < 1 || dueDay > 28) throw new Error("Due day must be 1–28");
      return activateJoin(active.id, {
        room_number: room.trim() || undefined,
        rent_amount: rentPaise,
        due_day: dueDay,
        deposit_amount: deposit.trim() ? rupeesToPaise(deposit) : undefined,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.joinRequests });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenants });
      setActive(null);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      setPhotoUrl(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) => rejectJoin(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.joinRequests }),
  });

  const pendingTenantIds = new Set(
    (tenantsQuery.data ?? [])
      .filter((t) => t.status === "pending_allocation")
      .map((t) => t.id)
  );
  const awaiting = (awaitingQuery.data ?? []).filter(
    (j) => j.tenant_id && pendingTenantIds.has(j.tenant_id)
  );
  const incomplete = incompleteQuery.data ?? [];
  const isLoading = awaitingQuery.isLoading || incompleteQuery.isLoading || tenantsQuery.isLoading;
  const isError = awaitingQuery.isError || incompleteQuery.isError || tenantsQuery.isError;
  const err = (awaitingQuery.error || incompleteQuery.error || tenantsQuery.error) as Error | null;

  const openAssign = async (j: JoinRequest) => {
    setActive(j);
    setRoom("");
    setRent("");
    setDueDay(5);
    setDeposit("");
    setError(null);
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    setPhotoUrl(null);
    if (j.tenant_id) {
      try {
        const blob = await getTenantIdPhotoBlob(j.tenant_id);
        setPhotoUrl(URL.createObjectURL(blob));
      } catch {
        // photo optional in UI if missing
      }
    }
  };

  return (
    <div className="space-y-8">
      <p className="text-sm text-ink-muted">
        {t("owner.joins.guidance")}
      </p>

      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-ink uppercase tracking-wider">
          {t("owner.joins.awaitingTitle")}
        </h2>
        <div className="bg-surface border border-hairline rounded-2xl overflow-hidden">
          <QueryState
            isLoading={isLoading}
            isError={isError}
            error={err}
            isEmpty={!isLoading && awaiting.length === 0}
            emptyMessage={t("owner.joins.emptyAwaiting")}
            onRetry={() => {
              awaitingQuery.refetch();
              incompleteQuery.refetch();
              tenantsQuery.refetch();
            }}
          >
            <div className="divide-y divide-hairline">
              {awaiting.map((j) => (
                <div key={j.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3 justify-between">
                  <div className="space-y-1 min-w-0">
                    <p className="font-medium text-ink">{j.name || "Unnamed"}</p>
                    <p className="text-xs text-ink-muted font-mono">{j.phone}</p>
                    {j.parent_name && (
                      <p className="text-xs text-ink-muted">{t("owner.joins.parent", { name: j.parent_name })}</p>
                    )}
                    {j.emergency_phone && (
                      <p className="text-xs text-ink-muted font-mono">{t("owner.joins.emergency", { phone: j.emergency_phone })}</p>
                    )}
                    {j.permanent_address && (
                      <p className="text-xs text-ink-muted truncate">{t("owner.joins.home", { address: j.permanent_address })}</p>
                    )}
                    {j.current_address && (
                      <p className="text-xs text-ink-muted truncate">{t("owner.joins.current", { address: j.current_address })}</p>
                    )}
                    {j.joined_on && (
                      <p className="text-xs text-ink-muted">{t("owner.joins.joinedOn", { date: formatDate(j.joined_on) })}</p>
                    )}
                  </div>
                  <button
                    onClick={() => void openAssign(j)}
                    className="px-3 py-2 rounded-xl bg-accent text-accent-contrast text-sm font-semibold shrink-0"
                  >
                    {t("owner.joins.assignButton")}
                  </button>
                </div>
              ))}
            </div>
          </QueryState>
        </div>
      </section>

      {incomplete.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-ink uppercase tracking-wider">
            {t("owner.joins.incompleteTitle")}
          </h2>
          <div className="bg-surface border border-hairline rounded-2xl overflow-hidden divide-y divide-hairline">
            {incomplete.map((j) => (
              <div key={j.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                <div>
                  <p className="font-medium text-ink">{j.name || "Unnamed"}</p>
                  <p className="text-xs text-ink-muted font-mono">{j.phone}</p>
                  <p className="text-xs text-ink-muted">{formatDate(j.created_at)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setRejectTarget(j)}
                  className="px-3 py-2 rounded-xl bg-surface text-danger text-sm"
                >
                  {t("common.reject")}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <Dialog
        open={Boolean(active)}
        onClose={() => {
          setActive(null);
          if (photoUrl) URL.revokeObjectURL(photoUrl);
          setPhotoUrl(null);
        }}
        title={active ? t("owner.joins.modalTitle", { name: active.name || active.phone }) : ""}
        size="md"
        busy={activateMutation.isPending}
        closeLabel={t("common.close")}
        dismissLabel={t("common.close")}
      >
        {active && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              activateMutation.mutate();
            }}
            className="space-y-3"
          >
            {error && <p role="alert" className="t-caption text-danger">{error}</p>}
            <div className="t-caption text-ink-muted space-y-1 rounded-[10px] bg-surface-muted p-3">
              {active.parent_name && <p>{t("owner.joins.parent", { name: active.parent_name })}</p>}
              {active.emergency_phone && <p className="font-mono">{t("owner.joins.emergency", { phone: active.emergency_phone })}</p>}
              {active.permanent_address && <p>{t("owner.joins.home", { address: active.permanent_address })}</p>}
              {active.current_address && <p>{t("owner.joins.current", { address: active.current_address })}</p>}
            </div>
            {photoUrl && (
              <img src={photoUrl} alt="ID photo" className="w-full max-h-48 object-contain rounded-[10px] bg-surface" />
            )}
            <div className="space-y-1">
              <label htmlFor="join-room" className="block t-caption font-medium text-ink-muted">
                {t("owner.joins.roomPlaceholder")}
              </label>
              <input
                id="join-room"
                value={room}
                onChange={(e) => setRoom(e.target.value)}
                placeholder={t("owner.joins.roomPlaceholder")}
                aria-label={t("owner.joins.roomPlaceholder")}
                className="w-full min-h-[44px] px-3 py-2 bg-surface border border-border-control rounded-[10px] text-base sm:t-body text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="join-rent" className="block t-caption font-medium text-ink-muted">
                {t("owner.joins.rentPlaceholder")}
              </label>
              <input
                id="join-rent"
                value={rent}
                onChange={(e) => setRent(e.target.value)}
                placeholder={t("owner.joins.rentPlaceholder")}
                aria-label={t("owner.joins.rentPlaceholder")}
                type="number"
                min={1}
                required
                className="w-full min-h-[44px] px-3 py-2 bg-surface border border-border-control rounded-[10px] text-base sm:t-body text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="join-due-day" className="block t-caption font-medium text-ink-muted">
                Due day {/* lint-allow-i18n */}
              </label>
              <input
                id="join-due-day"
                value={dueDay}
                onChange={(e) => setDueDay(Number(e.target.value))}
                aria-label="Due day"
                type="number"
                min={1}
                max={28}
                required
                className="w-full min-h-[44px] px-3 py-2 bg-surface border border-border-control rounded-[10px] text-base sm:t-body text-ink"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="join-deposit" className="block t-caption font-medium text-ink-muted">
                {t("owner.joins.depositPlaceholder")}
              </label>
              <input
                id="join-deposit"
                value={deposit}
                onChange={(e) => setDeposit(e.target.value)}
                placeholder={t("owner.joins.depositPlaceholder")}
                aria-label={t("owner.joins.depositPlaceholder")}
                type="number"
                className="w-full min-h-[44px] px-3 py-2 bg-surface border border-border-control rounded-[10px] text-base sm:t-body text-ink"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={activateMutation.isPending}
                onClick={() => {
                  setActive(null);
                  if (photoUrl) URL.revokeObjectURL(photoUrl);
                  setPhotoUrl(null);
                }}
                className="min-h-[44px] px-3 py-2 text-ink-muted"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={activateMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-[10px] bg-accent text-accent-contrast font-semibold t-body disabled:opacity-50"
              >
                {activateMutation.isPending && <Loader2 className="w-4 h-4 animate-spin inline mr-1" aria-hidden />}
                {t("owner.joins.confirmAssignment")}
              </button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(rejectTarget)}
        title={t("common.reject")}
        description={
          rejectTarget
            ? t("owner.joins.rejectConfirm", { name: rejectTarget.name || rejectTarget.phone })
            : ""
        }
        confirmLabel={t("common.reject")}
        cancelLabel={t("common.cancel")}
        danger
        busy={rejectMutation.isPending}
        onConfirm={() => {
          if (!rejectTarget) return;
          const id = rejectTarget.id;
          rejectMutation.mutate(id, {
            onSuccess: () => setRejectTarget(null),
          });
        }}
        onCancel={() => setRejectTarget(null)}
      />
    </div>
  );
};
