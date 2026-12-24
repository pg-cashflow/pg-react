import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/context";
import { listManagerHazards, resolveManagerHazard } from "@/api/gamification";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { useManagerAction } from "@/components/layout/ManagerShell";
import { useManagerCapabilities } from "@/components/layout/ManagerCapabilityContext";
import { QueryState } from "@/components/shared/QueryState";
import { formatDate } from "@/lib/utils";

export const HazardsView: React.FC = () => {
  const { user } = useAuth();
  const { handleCapabilityError } = useManagerCapabilities();
  const setAction = useManagerAction();
  const queryClient = useQueryClient();
  const propertyId = user?.property_id || "";
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    setAction(null);
    return () => setAction(null);
  }, [setAction]);

  const q = useQuery({
    queryKey: QUERY_KEYS.managerHazards(propertyId),
    queryFn: () => listManagerHazards(propertyId),
    enabled: !!propertyId,
  });

  useEffect(() => {
    if (q.isError) handleCapabilityError(q.error);
  }, [q.isError, q.error, handleCapabilityError]);

  const resolveMut = useMutation({
    mutationFn: (id: string) => resolveManagerHazard(id, "resolved", propertyId),
    onSuccess: (res) => {
      if (res.already_resolved) {
        setStatusMsg(/* lint-allow-i18n */ "Hazard was already resolved.");
      } else if (res.already_terminal) {
        setStatusMsg(`Hazard is already ${res.status}.`);
      } else {
        setStatusMsg(/* lint-allow-i18n */ "Hazard marked resolved.");
      }
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.managerHazards(propertyId) });
    },
    onError: (err) => {
      handleCapabilityError(err);
      setStatusMsg(null);
    },
  });

  return (
    <QueryState
      isLoading={q.isLoading}
      isError={q.isError}
      error={q.error as Error | null}
      isEmpty={!q.isLoading && (q.data?.length ?? 0) === 0}
      emptyMessage="No hazard reports."
      onRetry={() => q.refetch()}
    >
      <div className="space-y-3">
        {statusMsg ? (
          <div
            role="status"
            className="rounded-[12px] border border-hairline bg-accent-tint px-3 py-2 t-body-sm text-accent"
          >
            {statusMsg}
          </div>
        ) : null}
        {resolveMut.isError ? (
          <div
            role="alert"
            className="rounded-[12px] border border-danger/30 bg-danger/10 px-3 py-2 t-body-sm text-danger"
          >
            {(resolveMut.error as Error)?.message}
          </div>
        ) : null}
        {(q.data ?? []).map((h) => (
          <div key={h.id} className="rounded-[14px] border border-hairline bg-surface p-4">
            <div className="flex justify-between gap-3">
              <div>
                <div className="t-h3 capitalize">{h.category}</div>
                <p className="t-body-sm mt-1">{h.description}</p>
                <p className="t-caption text-ink-muted mt-1">
                  {formatDate(h.created_at)} · {h.status}
                </p>
              </div>
            </div>
            {h.status === "open" || h.status === "in_progress" ? (
              <button
                type="button"
                disabled={resolveMut.isPending}
                onClick={() => resolveMut.mutate(h.id)}
                className="mt-3 min-h-[44px] h-11 px-4 rounded-[10px] bg-accent text-accent-contrast t-caption font-semibold disabled:opacity-50"
              >
                {resolveMut.isPending && resolveMut.variables === h.id ? "Resolving..." : "Mark resolved"}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </QueryState>
  );
};
