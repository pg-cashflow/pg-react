import React, { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Building2, ArrowRight, AlertCircle, Loader2 } from "lucide-react";
import { lookupInvite } from "@/api/join";
import { setInviteCode } from "@/auth/storage";
import { ApiError } from "@/api/client";
import AuthLayout from "@/components/layout/AuthLayout";
import { ThemeToggle } from "@/components/common/ThemeToggle";
import { useLocale } from "@/i18n/provider";

export const InvitePage: React.FC = () => {
  const navigate = useNavigate();
  const { t } = useLocale();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [property, setProperty] = useState<{ property_name: string; owner_name: string } | null>(
    null
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const incoming = (params.get("code") || params.get("invite") || "").trim().toUpperCase();
    if (incoming) {
      // Prefill only; persist to localStorage ONLY after backend lookupInvite succeeds.
      setCode(incoming);
    }
  }, []);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (property) {
      navigate({ to: "/login" });
      return;
    }
    const trimmed = code.trim();
    if (!trimmed) {
      setError(/* lint-allow-i18n */ "Please enter an invite code.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const out = await lookupInvite(trimmed);
      setInviteCode(trimmed);
      setProperty({ property_name: out.property_name, owner_name: out.owner_name });
      navigate({ to: "/login" });
    } catch (err) {
      setProperty(null);
      // Clear any stale saved invite code when validation fails.
      setInviteCode("");
      setError(err instanceof ApiError ? err.message : "Invalid invite code");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative">
      <div className="absolute top-4 right-4 z-20">
        <ThemeToggle />
      </div>
      <AuthLayout
        icon={Building2}
        title="Join a property"
        subtitle="Enter your invite code, or sign in if you already have an account."
        footer={
          <button
            type="button"
            onClick={() => {
              setInviteCode("");
              navigate({ to: "/login" });
            }}
            className="text-ink-muted hover:text-ink text-sm underline"
          >
            Already have an account? Sign in
          </button>
        }
      >
        {error && (
          <div className="mb-4 p-3 rounded-[10px] bg-danger-tint border border-danger/20 text-danger text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {property && (
          <div className="mb-4 p-3 rounded-[10px] bg-success-tint border border-success/20 text-success text-sm font-medium">
            {property.property_name} · {property.owner_name}
          </div>
        )}

        <form onSubmit={handleLookup} className="space-y-4">
          <input
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase());
              if (property) setProperty(null);
            }}
            placeholder="Invite code"
            aria-label="Invite code" // lint-allow-i18n
            className="w-full h-12 px-4 bg-bg border border-border-control rounded-[10px] text-ink font-mono tracking-widest text-center text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            autoCapitalize="characters"
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 h-12 rounded-[10px] bg-accent text-accent-contrast font-semibold text-sm hover:bg-accent-pressed disabled:opacity-50"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <>{t("common.continue")} <ArrowRight className="w-4 h-4" /></>}
          </button>
        </form>
      </AuthLayout>
    </div>
  );
};
