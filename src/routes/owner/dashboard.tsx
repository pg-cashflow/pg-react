import React from "react";
import { useQuery } from "@tanstack/react-query";
import { getTenants } from "@/api/tenants";
import { getDues } from "@/api/dues";
import { getPayments, getReconciliation } from "@/api/payments";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { AmountBadge } from "@/components/shared/AmountBadge";
import { StatusPill } from "@/components/shared/StatusPill";
import { QueryState } from "@/components/shared/QueryState";
import {
  formatDate,
  formatMatchedBy,
  countOverdueDues,
  sumOverdueAmount,
  displayDueStatus,
  formatPendingDuesCount,
} from "@/lib/utils";
import { useLocale } from "@/i18n";
import {
  Users,
  Receipt,
  CreditCard,
  AlertTriangle,
  ArrowUpRight,
  TrendingUp,
  Clock,
  CheckCircle2,
} from "lucide-react";

interface DashboardProps {
  onNavigate: (tab: string) => void;
}

export const DashboardView: React.FC<DashboardProps> = ({ onNavigate }) => {
  const { t, locale } = useLocale();
  const tenantsQuery = useQuery({ queryKey: QUERY_KEYS.tenants, queryFn: getTenants });
  const duesQuery = useQuery({
    queryKey: QUERY_KEYS.dues(),
    queryFn: () => getDues(),
    refetchInterval: 30000,
  });
  const paymentsQuery = useQuery({
    queryKey: QUERY_KEYS.payments(),
    queryFn: () => getPayments(),
    refetchInterval: 30000,
  });
  const reconciliationQuery = useQuery({
    queryKey: QUERY_KEYS.reconciliation(),
    queryFn: () => getReconciliation(),
    refetchInterval: 30000,
  });

  const isLoading =
    tenantsQuery.isLoading ||
    duesQuery.isLoading ||
    paymentsQuery.isLoading ||
    reconciliationQuery.isLoading;
  const isError =
    tenantsQuery.isError ||
    duesQuery.isError ||
    paymentsQuery.isError ||
    reconciliationQuery.isError;
  const error =
    tenantsQuery.error ||
    duesQuery.error ||
    paymentsQuery.error ||
    reconciliationQuery.error;

  const tenants = tenantsQuery.data ?? [];
  const dues = duesQuery.data ?? [];
  const payments = paymentsQuery.data ?? [];
  const summary = reconciliationQuery.data;

  const activeTenants = tenants.filter((t) => t.status === "active");
  const overdueCount = countOverdueDues(dues);
  const totalOverduePaise = sumOverdueAmount(dues);
  const pendingCount = dues.filter((d) => d.status === "pending" || d.status === "partial").length;

  const recentDues = [...dues]
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);
  const recentPayments = [...payments]
    .sort((a, b) => new Date(b.matched_at).getTime() - new Date(a.matched_at).getTime())
    .slice(0, 5);

  const tenantMap = React.useMemo(
    () => new Map((tenantsQuery.data ?? []).map((t) => [t.id, t.name])),
    [tenantsQuery.data]
  );

  return (
    <QueryState
      isLoading={isLoading}
      isError={isError}
      error={error as Error | null}
      onRetry={() => {
        tenantsQuery.refetch();
        duesQuery.refetch();
        paymentsQuery.refetch();
        reconciliationQuery.refetch();
      }}
      loadingMessage={t("common.loading")}
    >
      <div className="space-y-6">
        <button
          type="button"
          onClick={() => onNavigate("reminders")}
          className="w-full text-left rounded-[14px] border border-hairline bg-surface px-5 py-4 flex items-center justify-between transition-colors hover:border-accent/40 hover:bg-accent-tint/40"
        >
          <div>
            <div className="t-h3">{t("dashboard.rentReminders")}</div>
            <p className="t-body-sm text-ink-muted mt-1">
              {t("dashboard.rentRemindersDesc")}
            </p>
          </div>
          <ArrowUpRight className="w-4 h-4 text-accent shrink-0" />
        </button>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-ink-muted uppercase">{t("dashboard.rentCollected")}</span>
              <TrendingUp className="w-5 h-5 text-success" />
            </div>
            <AmountBadge amount={summary?.rent_collected_paise ?? 0} variant="success" />
            <p className="text-xs text-ink-muted mt-1">{t("dashboard.period", { period: summary?.period ?? "—" })}</p>
          </div>

          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-ink-muted uppercase">{t("dashboard.outstanding")}</span>
              <Clock className="w-5 h-5 text-accent" />
            </div>
            <AmountBadge amount={summary?.outstanding_paise ?? 0} variant="warning" />
            <p className="text-xs text-ink-muted mt-1">{formatPendingDuesCount(pendingCount, t)}</p>
          </div>

          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-ink-muted uppercase">{t("dashboard.overdue")}</span>
              <AlertTriangle className="w-5 h-5 text-danger" />
            </div>
            <AmountBadge amount={totalOverduePaise} variant="danger" />
            <p className="text-xs text-ink-muted mt-1">{t("dashboard.overdueCount", { count: overdueCount })}</p>
          </div>

          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold text-ink-muted uppercase">{t("dashboard.activeTenants")}</span>
              <Users className="w-5 h-5 text-accent" />
            </div>
            <div className="t-display-num text-ink">{activeTenants.length}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="t-h3 text-ink flex items-center gap-2">
                <Receipt className="w-4 h-4 text-accent" />
                {t("dashboard.latestDues")}
              </h3>
              <button onClick={() => onNavigate("dues")} className="text-xs text-accent hover:underline flex items-center gap-1">
                {t("dashboard.viewAll")} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentDues.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">{t("query.emptyLedger")}</p>
            ) : (
              <div className="divide-y divide-hairline">
                {recentDues.map((due) => (
                  <div key={due.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-ink">{tenantMap.get(due.tenant_id) || t("tenant.profile")}</p>
                      <p className="text-xs text-ink-muted">{due.due_code} · {t("dashboard.dueOn", { date: formatDate(due.due_date, locale) })}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <AmountBadge amount={due.amount} />
                      <StatusPill status={displayDueStatus(due)} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-surface border border-hairline rounded-[14px] p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="t-h3 text-ink flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-success" />
                {t("dashboard.recentPayments")}
              </h3>
              <button onClick={() => onNavigate("payments")} className="text-xs text-accent hover:underline flex items-center gap-1">
                {t("dashboard.viewAll")} <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>
            {recentPayments.length === 0 ? (
              <p className="py-8 text-center text-xs text-ink-muted">{t("dashboard.noPayments")}</p>
            ) : (
              <div className="divide-y divide-hairline">
                {recentPayments.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-ink">{tenantMap.get(p.tenant_id) || t("tenant.profile")}</p>
                      <p className="text-xs text-ink-muted">
                        {formatDate(p.matched_at, locale)} · {formatMatchedBy(p.matched_by)}
                        {p.upi_txn_id ? ` (${p.upi_txn_id})` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <AmountBadge amount={p.amount} variant="success" />
                      <CheckCircle2 className="w-4 h-4 text-success" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </QueryState>
  );
};
