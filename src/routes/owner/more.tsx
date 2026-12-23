import React, { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { createTenant } from "@/api/tenants";
import { importStatements } from "@/api/payments";
import { QUERY_KEYS } from "@/lib/queryKeys";
import { rupeesToPaise } from "@/lib/utils";
import { Link } from "@tanstack/react-router";
import { ThemeSegmentedControl } from "@/components/common/ThemeToggle";
import { LanguageSegmentedControl } from "@/components/common/LanguageSelector";
import { ActiveSessionsCard } from "@/components/shared/ActiveSessionsCard";
import { SlotInviteCard } from "@/components/owner/SlotInviteCard";
import { PaymentGatewaySettingsCard } from "@/components/owner/PaymentGatewaySettingsCard";
import { useLocale } from "@/i18n";

export const MoreView: React.FC = () => {
  const { t } = useLocale();
  const queryClient = useQueryClient();
  const [walkName, setWalkName] = useState("");
  const [walkPhone, setWalkPhone] = useState("");
  const [walkRoom, setWalkRoom] = useState("");
  const [walkRent, setWalkRent] = useState("");
  const [walkDue, setWalkDue] = useState(5);
  const [walkDeposit, setWalkDeposit] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const walkMutation = useMutation({
    mutationFn: () =>
      createTenant({
        name: walkName.trim(),
        phone: walkPhone.trim() || undefined,
        room_number: walkRoom.trim() || undefined,
        rent_amount: rupeesToPaise(walkRent),
        due_day: walkDue,
        deposit_amount: walkDeposit.trim() ? rupeesToPaise(walkDeposit) : undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.tenants });
      setWalkName("");
      setWalkPhone("");
      setWalkRoom("");
      setWalkRent("");
      setWalkDeposit("");
      setFormError(null);
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const importMutation = useMutation({
    mutationFn: (file: File) => importStatements(file),
    onSuccess: (out) => {
      setImportMsg(`Imported ${out.row_count} rows · matched ${out.matched} · failed ${out.failed}`);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.dues() });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.payments() });
    },
    onError: (err: Error) => setImportMsg(err.message),
  });

  return (
    <div className="space-y-6 max-w-2xl text-ink">
      {/* Appearance / Theme Settings */}
      <section className="bg-surface border border-hairline rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="font-semibold text-ink">{t("settings.appearance")}</h3>
          <p className="text-xs text-ink-muted mt-0.5">{t("settings.appearanceDesc")}</p>
        </div>
        <ThemeSegmentedControl />
      </section>

      {/* Language Preferences */}
      <section className="bg-surface border border-hairline rounded-2xl p-5 space-y-3">
        <div>
          <h3 className="font-semibold text-ink">Language / భాష / மொழி / ಭಾಷೆ</h3> {/* lint-allow-i18n */}
          <p className="text-xs text-ink-muted mt-0.5">{t("owner.more.languageSelection")}</p>
        </div>
        <LanguageSegmentedControl />
      </section>

      {/* Payment Gateway & Rent Collection Mode */}
      <PaymentGatewaySettingsCard />

      <section className="bg-surface border border-hairline rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold text-ink">{t("notifications.title")}</h3>
        <p className="text-xs text-ink-muted">
          Rent reminders go out on WhatsApp three days before each due date. Automatic send needs pg-go cron.
        </p>
        <div className="flex flex-wrap gap-2">
          <Link to="/owner/reminders" className="inline-flex h-10 items-center px-4 rounded-[10px] bg-accent text-accent-contrast t-caption font-semibold">
            Open reminders
          </Link>
          <Link to="/owner/facility" className="inline-flex h-10 items-center px-4 rounded-[10px] border border-hairline t-caption font-semibold">
            Wardens, UPI & due day
          </Link>
        </div>
      </section>

      {/* Room-bound Slot Invites */}
      <SlotInviteCard />

      {/* Walk-in tenant */}
      <section className="bg-surface border border-hairline rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold text-ink">{t("owner.more.addWalkInTenant")}</h3>
        <p className="text-xs text-ink-muted">
          Creates an active tenant directly without a join request.
        </p>
        {formError && <p className="text-xs text-danger">{formError}</p>}
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!walkName.trim() || rupeesToPaise(walkRent) <= 0) {
              setFormError("Name and rent are required");
              return;
            }
            walkMutation.mutate();
          }}
        >
          <input
            value={walkName}
            onChange={(e) => setWalkName(e.target.value)}
            placeholder="Name *"
            aria-label="Tenant full name" // lint-allow-i18n
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <input
            value={walkPhone}
            onChange={(e) => setWalkPhone(e.target.value)}
            placeholder="Phone (optional)"
            aria-label="Tenant phone number" // lint-allow-i18n
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <input
            value={walkRoom}
            onChange={(e) => setWalkRoom(e.target.value)}
            placeholder="Room"
            aria-label="Room number" // lint-allow-i18n
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <input
            value={walkRent}
            onChange={(e) => setWalkRent(e.target.value)}
            placeholder="Rent ₹ *"
            aria-label="Monthly rent in rupees" // lint-allow-i18n
            type="number"
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <input
            value={walkDue}
            onChange={(e) => setWalkDue(Number(e.target.value))}
            aria-label="Due day of month" // lint-allow-i18n
            type="number"
            min={1}
            max={28}
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <input
            value={walkDeposit}
            onChange={(e) => setWalkDeposit(e.target.value)}
            placeholder="Deposit ₹ (optional)"
            aria-label="Security deposit in rupees" // lint-allow-i18n
            type="number"
            className="w-full px-3 py-2 bg-bg border border-border-control rounded-xl text-sm text-ink placeholder-ink-faint focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          />
          <button
            type="submit"
            disabled={walkMutation.isPending}
            className="px-4 py-2 rounded-xl bg-accent text-accent-contrast text-sm font-semibold hover:bg-accent-pressed transition active:scale-95 disabled:opacity-50"
          >
            {walkMutation.isPending && <Loader2 className="w-4 h-4 animate-spin inline mr-1" />}
            Create walk-in
          </button>
        </form>
      </section>

      {/* CSV import */}
      <section className="bg-surface border border-hairline rounded-2xl p-5 space-y-3">
        <h3 className="font-semibold text-ink">{t("owner.more.bankStatementCsv")}</h3>
        {importMsg && <p className="text-xs text-ink-muted">{importMsg}</p>}
        <input
          type="file"
          accept=".csv,text/csv"
          aria-label="Import tenants CSV file" // lint-allow-i18n
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) importMutation.mutate(f);
          }}
          className="text-sm text-ink-muted"
        />
      </section>

      {/* Active Sessions */}
      <ActiveSessionsCard />
    </div>
  );
};
