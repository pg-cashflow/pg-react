import React, { createContext, useCallback, useContext, useMemo, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/auth/context";
import { ApiError } from "@/api/client";
import { getManagerCapabilities } from "@/api/gamification";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { ShieldAlert } from "lucide-react";

export interface ManagerCapabilitiesState {
  isLoading: boolean;
  isError: boolean;
  isOwner: boolean;
  capabilities: ReadonlySet<string>;
  hasCapability: (cap: string) => boolean;
  hasAnyCapability: (...caps: string[]) => boolean;
  handleCapabilityError: (err: unknown) => void;
  refreshCapabilities: () => Promise<void>;
}

const DEFAULT_STATE: ManagerCapabilitiesState = {
  isLoading: false,
  isError: false,
  isOwner: false,
  capabilities: new Set(),
  hasCapability: () => false,
  hasAnyCapability: () => false,
  handleCapabilityError: () => {},
  refreshCapabilities: async () => {},
};

const ManagerCapabilitiesCtx = createContext<ManagerCapabilitiesState>(DEFAULT_STATE);

export const useManagerCapabilities = () => useContext(ManagerCapabilitiesCtx);

export const ManagerCapabilitiesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const propertyId = user?.property_id || "";
  const inFlightRefresh = useRef<Promise<void> | null>(null);

  const capsQuery = useQuery({
    queryKey: QUERY_KEYS.managerCapabilities(propertyId),
    queryFn: () => getManagerCapabilities(propertyId),
    enabled: !!propertyId,
    refetchOnWindowFocus: true,
    retry: false,
  });

  const refreshCapabilities = useCallback(async () => {
    if (!propertyId) return;
    if (inFlightRefresh.current) {
      return inFlightRefresh.current;
    }
    const p = queryClient
      .invalidateQueries({ queryKey: QUERY_KEYS.managerCapabilities(propertyId) })
      .then(() => undefined)
      .finally(() => {
        inFlightRefresh.current = null;
      });
    inFlightRefresh.current = p;
    return p;
  }, [propertyId, queryClient]);

  // Trigger single-flight refresh ONLY on 403 + auth.capabilityDenied (never on auth.noPropertyScope or generic auth.forbidden).
  // Never auto-replay the failed mutation.
  const handleCapabilityError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 403 && err.code === "auth.capabilityDenied") {
        void refreshCapabilities();
      }
    },
    [refreshCapabilities]
  );

  const value = useMemo<ManagerCapabilitiesState>(() => {
    const isOwner = user?.role === "owner" || capsQuery.data?.is_owner === true;
    const capSet = new Set<string>(capsQuery.data?.capabilities ?? []);
    const ready = !capsQuery.isLoading && !capsQuery.isError;
    return {
      isLoading: capsQuery.isLoading,
      isError: capsQuery.isError,
      isOwner,
      capabilities: capSet,
      hasCapability: (cap: string) => (isOwner ? true : ready && capSet.has(cap)),
      hasAnyCapability: (...caps: string[]) => (isOwner ? true : ready && caps.some((c) => capSet.has(c))),
      handleCapabilityError,
      refreshCapabilities,
    };
  }, [user?.role, capsQuery.data, capsQuery.isLoading, capsQuery.isError, handleCapabilityError, refreshCapabilities]);

  return <ManagerCapabilitiesCtx.Provider value={value}>{children}</ManagerCapabilitiesCtx.Provider>;
};

export const RequireManagerCapability: React.FC<{
  anyOf: string[];
  children: React.ReactNode;
}> = ({ anyOf, children }) => {
  const { isLoading, isError, isOwner, hasAnyCapability, refreshCapabilities } = useManagerCapabilities();

  if (isOwner) {
    return <>{children}</>;
  }
  if (isLoading) {
    return (
      <div role="status" className="rounded-[14px] border border-hairline bg-surface p-6 text-center t-body-sm text-ink-muted">
        {/* lint-allow-i18n */}Checking permissions…
      </div>
    );
  }
  if (isError) {
    return (
      <div role="alert" className="rounded-[14px] border border-danger/30 bg-danger/10 p-6 text-center space-y-3">
        <div className="t-body-sm text-danger">{/* lint-allow-i18n */}Unable to verify your permissions right now.</div>
        <button
          type="button"
          onClick={() => void refreshCapabilities()}
          className="h-11 px-4 rounded-[10px] bg-surface border border-hairline t-body-sm font-semibold"
        >
          {/* lint-allow-i18n */}Retry
        </button>
      </div>
    );
  }
  if (!hasAnyCapability(...anyOf)) {
    return (
      <div role="status" className="rounded-[14px] border border-hairline bg-surface p-6 text-center space-y-2">
        <ShieldAlert className="w-6 h-6 text-ink-muted mx-auto" />
        <div className="t-h3">{/* lint-allow-i18n */}Access restricted</div>
        <p className="t-body-sm text-ink-muted">
          {/* lint-allow-i18n */}You do not have permission to view this section. Ask the property owner if you need access.
        </p>
      </div>
    );
  }
  return <>{children}</>;
};
