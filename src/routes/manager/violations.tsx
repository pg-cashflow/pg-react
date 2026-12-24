import React, { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useAuth } from "@/auth/context";
import { logManagerViolation, searchManagerViolationTenants } from "@/api/gamification";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { useManagerAction } from "@/components/layout/ManagerShell";
import { useManagerCapabilities } from "@/components/layout/ManagerCapabilityContext";
import { validateAndProcessImage } from "@/lib/imageValidation";
import { Camera, X, AlertCircle, CheckCircle2, Loader2, Search } from "lucide-react";
import { useLocale } from "@/i18n";

function fileToB64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res((r.result as string).split(",")[1] || "");
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

export const ViolationsView: React.FC = () => {
  const { t } = useLocale();
  const { user } = useAuth();
  const { handleCapabilityError } = useManagerCapabilities();
  const setAction = useManagerAction();
  const propertyId = user?.property_id || "";
  const [tenantId, setTenantId] = useState("");
  const [selectedTenantLabel, setSelectedTenantLabel] = useState("");
  const [searchText, setSearchText] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [ruleCode, setRuleCode] = useState("");
  const [severity, setSeverity] = useState<"safety" | "lifestyle">("lifestyle");
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [isValidatingPhoto, setIsValidatingPhoto] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchText.trim()), 250);
    return () => clearTimeout(timer);
  }, [searchText]);

  // Clear selected tenant when property context changes so stale IDs can never be submitted.
  useEffect(() => {
    setTenantId("");
    setSelectedTenantLabel("");
    setSearchText("");
    setDebouncedQuery("");
  }, [propertyId]);

  const pickerQuery = useQuery({
    queryKey: QUERY_KEYS.managerViolationTenants(propertyId, debouncedQuery),
    queryFn: () => searchManagerViolationTenants(propertyId, debouncedQuery),
    enabled: !!propertyId && !tenantId && Array.from(debouncedQuery).length >= 2,
    staleTime: 0,
    gcTime: 0, // do not retain picker directory results in cache longer than needed
  });

  useEffect(() => {
    if (pickerQuery.isError) handleCapabilityError(pickerQuery.error);
  }, [pickerQuery.isError, pickerQuery.error, handleCapabilityError]);

  useEffect(() => {
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawFile = e.target.files?.[0];
    e.target.value = "";
    if (!rawFile) return;

    setIsValidatingPhoto(true);
    setPhotoError(null);

    try {
      const processed = await validateAndProcessImage(rawFile);
      if (photoPreview) URL.revokeObjectURL(photoPreview);
      setPhoto(processed);
      setPhotoPreview(URL.createObjectURL(processed));
      setPhotoError(null);
    } catch (err: unknown) {
      setPhoto(null);
      setPhotoPreview(null);
      setPhotoError(err instanceof Error ? err.message : "Invalid image file");
    } finally {
      setIsValidatingPhoto(false);
    }
  };

  const clearPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhoto(null);
    setPhotoPreview(null);
    setPhotoError(null);
  };

  const mut = useMutation({
    mutationFn: async () =>
      logManagerViolation(
        {
          tenant_id: tenantId.trim(),
          rule_code: ruleCode.trim(),
          severity,
          description: description.trim(),
          evidence_base64: photo ? await fileToB64(photo) : undefined,
        },
        propertyId
      ),
    onSuccess: () => {
      setMsg("Violation logged.");
      setDescription("");
      setRuleCode("");
      setTenantId("");
      setSelectedTenantLabel("");
      setSearchText("");
      clearPhoto();
    },
    onError: (e: Error) => {
      handleCapabilityError(e);
      setMsg(e.message);
    },
  });

  const { mutate: logMutate, isPending: logBusy } = mut;
  useEffect(() => {
    setAction({
      label: "Log violation",
      onClick: () => logMutate(),
      busy: logBusy,
      disabled: !tenantId.trim() || !ruleCode.trim() || !description.trim() || !!photoError || isValidatingPhoto,
    });
    return () => setAction(null);
  }, [setAction, logMutate, logBusy, tenantId, ruleCode, description, photoError, isValidatingPhoto]);

  return (
    <div className="space-y-3">
      <h1 className="t-h1">{t("manager.violations.logTitle")}</h1>
      {tenantId ? (
        <div className="flex items-center justify-between gap-2 rounded-[10px] border border-accent bg-accent-tint px-3 py-2.5 min-h-[48px]">
          <span className="t-body-sm font-medium text-ink">{selectedTenantLabel}</span>
          <button
            type="button"
            aria-label="Clear selected tenant" // lint-allow-i18n
            onClick={() => {
              setTenantId("");
              setSelectedTenantLabel("");
              setSearchText("");
            }}
            className="grid h-11 w-11 place-items-center rounded-[10px] text-ink-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
            <input
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search tenant by name or room (min 2 chars)" // lint-allow-i18n
              aria-label="Search tenant" // lint-allow-i18n
              className="w-full h-12 rounded-[10px] border border-border-control bg-surface pl-9 pr-3 text-base"
            />
          </div>
          {pickerQuery.isFetching ? (
            <div role="status" className="t-caption text-ink-muted px-1">{/* lint-allow-i18n */}Searching active tenants…</div>
          ) : pickerQuery.isError ? (
            <div role="alert" className="t-caption text-danger px-1">
              {(pickerQuery.error as Error)?.message || /* lint-allow-i18n */ "Could not search tenants"}
            </div>
          ) : Array.from(debouncedQuery).length >= 2 && (pickerQuery.data?.length ?? 0) === 0 ? (
            <div className="t-caption text-ink-muted px-1">{/* lint-allow-i18n */}No matching active tenants.</div>
          ) : (pickerQuery.data?.length ?? 0) > 0 ? (
            <ul role="listbox" aria-label="Matching active tenants" className="rounded-[10px] border border-hairline bg-surface divide-y divide-hairline overflow-hidden">{/* lint-allow-i18n */}
              {(pickerQuery.data ?? []).map((item) => {
                const label = item.room_label ? `${item.full_name} · ${item.room_label}` : item.full_name;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setTenantId(item.id);
                        setSelectedTenantLabel(label);
                      }}
                      className="w-full min-h-[44px] px-3 py-2 text-left t-body-sm hover:bg-accent-tint flex items-center justify-between gap-2"
                    >
                      <span className="font-medium text-ink">{item.full_name}</span>
                      {item.room_label ? <span className="t-caption text-ink-muted">{item.room_label}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>
      )}
      <input
        value={ruleCode}
        onChange={(e) => setRuleCode(e.target.value)}
        placeholder="Rule code"
        aria-label="Rule code" // lint-allow-i18n
        className="w-full h-12 rounded-[10px] border border-border-control bg-surface px-3"
      />
      <div className="grid grid-cols-2 gap-2">
        {(["lifestyle", "safety"] as const).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSeverity(s)}
            className={`h-11 rounded-[10px] border capitalize ${
              severity === s ? "bg-accent-tint border-accent" : "border-hairline bg-surface"
            }`}
          >
            {s}
          </button>
        ))}
      </div>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="What happened"
        aria-label="Violation description" // lint-allow-i18n
        className="w-full min-h-[88px] rounded-[10px] border border-border-control bg-surface px-3 py-2"
      />

      <div>
        <label className="block text-xs font-semibold text-ink mb-1.5">{t("manager.violations.evidencePhotoOptional")}</label>
        {photoPreview ? (
          <div className="relative rounded-[12px] border border-hairline p-2 bg-surface flex items-center gap-3">
            <img src={photoPreview} alt="Preview" className="w-14 h-14 rounded-lg object-cover border border-hairline" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-ink truncate">{photo?.name}</p>
              <p className="t-micro text-accent flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="w-3.5 h-3.5 inline" />
                Validated ({(Number(photo?.size || 0) / 1024).toFixed(0)} KB)
              </p>
            </div>
            <button
              type="button"
              onClick={clearPhoto}
              className="p-1.5 rounded-full hover:bg-hairline/40 text-ink-muted hover:text-danger"
              title="Remove photo"
              aria-label="Remove photo"
            >
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
        ) : (
          <label
            className={`flex items-center justify-center gap-2 h-12 rounded-[10px] border border-dashed px-4 cursor-pointer transition ${
              photoError ? "border-danger bg-danger-tint/20 text-danger" : "border-hairline bg-surface hover:bg-hairline/20 text-ink"
            }`}
          >
            {isValidatingPhoto ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span className="text-xs font-medium">{t("manager.violations.checkingFile")}</span>
              </>
            ) : (
              <>
                <Camera className="h-4 w-4 text-ink-muted" />
                <span className="text-xs font-semibold">{t("manager.violations.attachPhoto")}</span>
              </>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={isValidatingPhoto}
              onChange={handlePhotoSelect}
            />
          </label>
        )}

        {photoError && (
          <div className="p-2.5 rounded-xl bg-danger-tint border border-danger/20 text-danger text-xs font-medium mt-1.5 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
            <span>{photoError}</span>
          </div>
        )}
      </div>

      {msg && <p className="t-body-sm text-ink-muted">{msg}</p>}
    </div>
  );
};
