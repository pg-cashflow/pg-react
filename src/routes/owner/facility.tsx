import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { QueryErrorBanner } from "@/components/shared/QueryState";
import {
  listOwnerFloors,
  createOwnerFloor,
  listOwnerRooms,
  createOwnerRoom,
  createOwnerManager,
  listOwnerManagers,
  updateOwnerManagerCapabilities,
  getOwnerGamificationSettings,
  updateOwnerGamificationSettings,
} from "@/api/gamification";
import { getProperties, switchProperty } from "@/api/properties";
import { getStoredUser } from "@/auth/storage";
import { QUERY_KEYS } from "@/lib/queryKeys";
import {
  Building2,
  Layers,
  DoorOpen,
  UserCheck,
  Sliders,
  Plus,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Award,
  Sparkles,
  ShieldCheck,
  CreditCard,
  KeyRound,
} from "lucide-react";
import type { PropertyGamificationSettings } from "@pg/types";
import { AddPropertyModal } from "@/components/owner/AddPropertyModal";
import { QuickLayoutModal } from "@/components/owner/QuickLayoutModal";
import { PaymentGatewaySettingsCard } from "@/components/owner/PaymentGatewaySettingsCard";
import { ManagerMfaBootstrapModal } from "@/components/owner/ManagerMfaBootstrapModal";
import { useLocale } from "@/i18n";
import { formatDate } from "@/lib/utils";

export const OwnerFacilityView: React.FC = () => {
  const { t, locale } = useLocale();
  const queryClient = useQueryClient();

  // Selected property
  const propertiesQuery = useQuery({
    queryKey: QUERY_KEYS.properties,
    queryFn: getProperties,
  });
  const properties = propertiesQuery.data;
  const [propertyId, setPropertyId] = useState<string>("");
  const [mfaBootstrapManager, setMfaBootstrapManager] = useState<{ id: string; phone: string } | null>(null);

  React.useEffect(() => {
    if (!propertyId && properties && properties.length > 0) {
      const stored = getStoredUser();
      const match = properties.find((p) => p.id === stored?.property_id);
      setPropertyId(match ? match.id : properties[0].id);
    }
  }, [properties, propertyId]);

  const handlePropertyChange = async (newId: string) => {
    setMfaBootstrapManager(null);
    setPropertyId(newId);
    setMsg(null);
    try {
      await switchProperty(newId);
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.properties });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerFloors(newId) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerRooms(newId) });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerGamificationSettings(newId) });
    } catch {
      // non-fatal
    }
  };

  const propertyList = properties ?? [];

  // Tab: floors | rooms | wardens | gamification | gateway
  const [tab, setTab] = useState<"floors" | "rooms" | "wardens" | "gamification" | "gateway">("floors");

  // Add Floor state
  const [floorNumber, setFloorNumber] = useState("");
  const [floorName, setFloorName] = useState("");

  // Add Room state
  const [roomNumber, setRoomNumber] = useState("");
  const [roomFloorId, setRoomFloorId] = useState("");
  const [roomCapacity, setRoomCapacity] = useState("2");
  const [includedUnits, setIncludedUnits] = useState("100");

  // Add Manager state
  const [managerPhone, setManagerPhone] = useState("");

  // Modals for New Property & Quick Layout
  const [isAddPropertyOpen, setIsAddPropertyOpen] = useState(false);
  const [isQuickLayoutOpen, setIsQuickLayoutOpen] = useState(false);

  // Feedback messages
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Queries
  const floorsQuery = useQuery({
    queryKey: QUERY_KEYS.ownerFloors(propertyId),
    queryFn: () => listOwnerFloors(propertyId),
    enabled: !!propertyId,
  });

  const roomsQuery = useQuery({
    queryKey: QUERY_KEYS.ownerRooms(propertyId),
    queryFn: () => listOwnerRooms(propertyId),
    enabled: !!propertyId,
  });

  const settingsQuery = useQuery({
    queryKey: QUERY_KEYS.ownerGamificationSettings(propertyId),
    queryFn: () => getOwnerGamificationSettings(propertyId),
    enabled: !!propertyId,
  });

  const managersQuery = useQuery({
    queryKey: QUERY_KEYS.ownerManagers(propertyId),
    queryFn: () => listOwnerManagers(propertyId),
    enabled: !!propertyId,
  });
  const managers = managersQuery.data ?? [];

  // Settings local state
  const [settings, setSettings] = useState<PropertyGamificationSettings | null>(null);

  React.useEffect(() => {
    if (settingsQuery.data?.settings) {
      setSettings(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  // Mutations
  const addFloorMutation = useMutation({
    mutationFn: () =>
      createOwnerFloor({
        property_id: propertyId,
        floor_number: parseInt(floorNumber, 10),
        name: floorName.trim(),
      }),
    onSuccess: () => {
      setMsg({ type: "ok", text: "Floor added successfully." });
      setFloorNumber("");
      setFloorName("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerFloors(propertyId) });
    },
    onError: (err: Error) => setMsg({ type: "err", text: err.message }),
  });

  const addRoomMutation = useMutation({
    mutationFn: () =>
      createOwnerRoom({
        property_id: propertyId,
        floor_id: roomFloorId,
        room_number: roomNumber.trim(),
        capacity: parseInt(roomCapacity, 10),
        included_units: parseInt(includedUnits, 10),
      }),
    onSuccess: () => {
      setMsg({ type: "ok", text: "Room created successfully." });
      setRoomNumber("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerRooms(propertyId) });
    },
    onError: (err: Error) => setMsg({ type: "err", text: err.message }),
  });

  const ALL_DELEGABLE_CAPS = [
    "slot_invites.create",
    "tenants.view",
    "dues.view",
    "attendance.mark",
    "inspections.write",
    "meters.write",
    "kitchen.headcount",
    "expenses.post",
    "expenses.void",
  ];

  const updateCapsMutation = useMutation({
    mutationFn: ({ managerId, grant }: { managerId: string; grant: string[] }) =>
      updateOwnerManagerCapabilities(propertyId, managerId, grant),
    onSuccess: () => {
      setMsg({ type: "ok", text: "Manager permissions updated successfully!" });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerManagers(propertyId) });
    },
    onError: (err: Error) => setMsg({ type: "err", text: err.message }),
  });

  const addManagerMutation = useMutation({
    mutationFn: () => createOwnerManager({ property_id: propertyId, phone: managerPhone.trim() }),
    onSuccess: () => {
      setMsg({ type: "ok", text: "Warden / Manager provisioned! All operational permissions granted." });
      setManagerPhone("");
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerManagers(propertyId) });
    },
    onError: (err: Error) => setMsg({ type: "err", text: err.message }),
  });

  const updateSettingsMutation = useMutation({
    mutationFn: () => {
      if (!settings) throw new Error("No settings to save");
      return updateOwnerGamificationSettings(settings);
    },
    onSuccess: () => {
      setMsg({ type: "ok", text: "Gamification & utility settings saved!" });
      queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ownerGamificationSettings(propertyId) });
    },
    onError: (err: Error) => setMsg({ type: "err", text: err.message }),
  });

  const floors = floorsQuery.data ?? [];
  const rooms = roomsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <QueryErrorBanner
        isError={
          propertiesQuery.isError ||
          floorsQuery.isError ||
          roomsQuery.isError ||
          settingsQuery.isError ||
          managersQuery.isError
        }
        onRetry={() => {
          if (propertiesQuery.isError) propertiesQuery.refetch();
          if (floorsQuery.isError) floorsQuery.refetch();
          if (roomsQuery.isError) roomsQuery.refetch();
          if (settingsQuery.isError) settingsQuery.refetch();
          if (managersQuery.isError) managersQuery.refetch();
        }}
      />
      {/* Property Selector & Subnav */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-surface border border-hairline rounded-2xl p-5">
        <div>
          <h2 className="text-base font-semibold text-ink flex items-center gap-2">
            <Building2 className="w-5 h-5 text-accent" />
            Facility & Operations Management
          </h2>
          <p className="text-xs text-ink-muted mt-0.5">
            Configure physical building floors, rooms, warden accounts, and gamification rules.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {propertyList.length > 0 && (
            <select
              value={propertyId}
              aria-label="Select property" // lint-allow-i18n
              onChange={(e) => handlePropertyChange(e.target.value)}
              className="px-3 py-2 bg-surface border border-border-control rounded-xl text-xs text-ink font-medium"
            >
              {propertyList.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => setIsAddPropertyOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-accent text-accent-contrast rounded-xl text-xs font-semibold hover:bg-accent/90 transition shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>{t("owner.facility.newProperty")}</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
            msg.type === "ok"
              ? "bg-success-tint border border-success/20 text-success"
              : "bg-danger-tint border border-danger/20 text-danger"
          }`}
        >
          {msg.type === "ok" ? <CheckCircle2 className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 p-1.5 bg-surface border border-hairline rounded-2xl overflow-x-auto">
        <button
          onClick={() => setTab("floors")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "floors" ? "bg-accent text-accent-contrast" : "text-ink-muted hover:text-ink"
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Floors ({floors.length})</span>
        </button>
        <button
          onClick={() => setTab("rooms")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "rooms" ? "bg-accent text-accent-contrast" : "text-ink-muted hover:text-ink"
          }`}
        >
          <DoorOpen className="w-4 h-4" />
          <span>Rooms ({rooms.length})</span>
        </button>
        <button
          onClick={() => setTab("wardens")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "wardens" ? "bg-accent text-accent-contrast" : "text-ink-muted hover:text-ink"
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>Wardens / Managers ({managers.length})</span>
        </button>
        <button
          onClick={() => setTab("gamification")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "gamification" ? "bg-accent text-accent-contrast" : "text-ink-muted hover:text-ink"
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>{t("owner.facility.gamificationRules")}</span>
        </button>
        <button
          onClick={() => setTab("gateway")}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition ${
            tab === "gateway" ? "bg-accent text-accent-contrast" : "text-ink-muted hover:text-ink"
          }`}
        >
          <CreditCard className="w-4 h-4" />
          <span>{t("owner.facility.paymentGateway")}</span>
        </button>
      </div>

      {/* 1. Floors */}
      {tab === "floors" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-surface border border-hairline rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Plus className="w-4 h-4 text-accent" /> Add Floor
            </h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="facility-floor-number" className="block t-label font-medium text-ink mb-1">{t("owner.facility.floorNumber")}</label>
                <input
                  id="facility-floor-number"
                  type="number"
                  value={floorNumber}
                  onChange={(e) => setFloorNumber(e.target.value)}
                  placeholder="e.g. 1"
                  className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                />
              </div>
              <div>
                <label htmlFor="facility-floor-name" className="block t-label font-medium text-ink mb-1">{t("owner.facility.floorNameDesc")}</label>
                <input
                  id="facility-floor-name"
                  value={floorName}
                  onChange={(e) => setFloorName(e.target.value)}
                  placeholder="e.g. First Floor - North"
                  className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                />
              </div>
              <button
                onClick={() => addFloorMutation.mutate()}
                disabled={addFloorMutation.isPending || !floorNumber || !floorName}
                className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast font-semibold text-xs hover:bg-accent/90 disabled:opacity-50"
              >
                {addFloorMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Create Floor"}
              </button>
            </div>
          </div>

          <div className="md:col-span-2 bg-surface border border-hairline rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">{t("owner.facility.floorsInProperty")}</h3>
              <button
                type="button"
                onClick={() => setIsQuickLayoutOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-accent-tint text-accent border border-accent/20 rounded-xl text-xs font-semibold hover:bg-accent hover:text-accent-contrast transition shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("owner.facility.quickSetup")}</span>
              </button>
            </div>
            <div className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
              {floors.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-ink-muted">{t("owner.facility.noFloorsAdded")}</p>
                  <button
                    type="button"
                    onClick={() => setIsQuickLayoutOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-accent-contrast rounded-xl text-xs font-semibold hover:bg-accent/90 transition shadow-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t("owner.facility.quickGenerateLayout")}</span>
                  </button>
                </div>
              ) : (
                floors.map((f) => (
                  <div key={f.id} className="p-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-ink">Floor {f.floor_number}</span>
                    <span className="text-ink-muted">{f.name}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2. Rooms */}
      {tab === "rooms" && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-surface border border-hairline rounded-2xl p-5 space-y-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Plus className="w-4 h-4 text-accent" /> Add Room
            </h3>
            <div className="space-y-3">
              <div>
                <label htmlFor="facility-room-floor" className="block t-label font-medium text-ink mb-1">{t("owner.facility.floor")}</label>
                <select
                  id="facility-room-floor"
                  value={roomFloorId}
                  onChange={(e) => setRoomFloorId(e.target.value)}
                  className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                >
                  <option value="">{t("owner.facility.selectFloor")}</option>
                  {floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      Floor {f.floor_number} — {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="facility-room-number" className="block t-label font-medium text-ink mb-1">{t("owner.facility.roomNumberName")}</label>
                <input
                  id="facility-room-number"
                  value={roomNumber}
                  onChange={(e) => setRoomNumber(e.target.value)}
                  placeholder="e.g. 101"
                  className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="facility-room-capacity" className="block t-label font-medium text-ink mb-1">{t("owner.facility.capacity")}</label>
                  <input
                    id="facility-room-capacity"
                    type="number"
                    value={roomCapacity}
                    onChange={(e) => setRoomCapacity(e.target.value)}
                    className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                  />
                </div>
                <div>
                  <label htmlFor="facility-included-units" className="block t-label font-medium text-ink mb-1">{t("owner.facility.includedUnitsKwh")}</label>
                  <input
                    id="facility-included-units"
                    type="number"
                    value={includedUnits}
                    onChange={(e) => setIncludedUnits(e.target.value)}
                    className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
                  />
                </div>
              </div>
              <button
                onClick={() => addRoomMutation.mutate()}
                disabled={addRoomMutation.isPending || !roomNumber || !roomFloorId}
                className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast font-semibold text-xs hover:bg-accent/90 disabled:opacity-50"
              >
                {addRoomMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Create Room"}
              </button>
            </div>
          </div>

          <div className="md:col-span-2 bg-surface border border-hairline rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink">{t("owner.facility.roomsInProperty")}</h3>
              <button
                type="button"
                onClick={() => setIsQuickLayoutOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-accent-tint text-accent border border-accent/20 rounded-xl text-xs font-semibold hover:bg-accent hover:text-accent-contrast transition shadow-sm"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{t("owner.facility.quickSetup")}</span>
              </button>
            </div>
            <div className="divide-y divide-hairline border border-hairline rounded-xl overflow-hidden">
              {rooms.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <p className="text-xs text-ink-muted">{t("owner.facility.noRoomsConfigured")}</p>
                  <button
                    type="button"
                    onClick={() => setIsQuickLayoutOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-accent text-accent-contrast rounded-xl text-xs font-semibold hover:bg-accent/90 transition shadow-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{t("owner.facility.quickGenerateLayout")}</span>
                  </button>
                </div>
              ) : (
                rooms.map((r) => (
                  <div key={r.id} className="p-3 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-semibold text-ink">Room {r.room_number}</span>
                      <span className="text-ink-muted t-micro block">Capacity: {r.capacity} beds</span>
                    </div>
                    <span className="font-mono text-ink-muted">{r.included_units} kWh included</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* 3. Wardens / Managers */}
      {tab === "wardens" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-hairline rounded-2xl p-6 space-y-4">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-accent" /> Provision Warden Account
            </h3>
            <p className="text-xs text-ink-muted">
              Grant warden privileges scoped strictly to this property. They will sign in using Phone OTP.
            </p>
            <div className="space-y-3">
              <div>
                <label htmlFor="facility-manager-phone" className="block t-label font-medium text-ink mb-1">{t("owner.facility.phoneHelper")}</label>
                <input
                  id="facility-manager-phone"
                  value={managerPhone}
                  onChange={(e) => setManagerPhone(e.target.value)}
                  placeholder="e.g. 9876543210 or +919876543210"
                  className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink font-mono"
                />
                <span className="t-micro text-ink-muted mt-1 block">
                  Standard 10-digit Indian mobile number or international + format.
                </span>
              </div>
              <button
                onClick={() => addManagerMutation.mutate()}
                disabled={addManagerMutation.isPending || !managerPhone.trim()}
                className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast font-semibold text-xs hover:bg-accent/90 disabled:opacity-50"
              >
                {addManagerMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Assign Warden"}
              </button>
            </div>
          </div>

          <div className="bg-surface border border-hairline rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-accent" /> Active Property Wardens ({managers.length})
              </h3>
              {managersQuery.isLoading && <Loader2 className="w-4 h-4 animate-spin text-ink-muted" />}
            </div>

            {managers.length === 0 ? (
              <div className="p-6 text-center text-xs text-ink-muted border border-dashed border-hairline rounded-xl">
                No wardens provisioned for this property yet.
              </div>
            ) : (
              <div className="space-y-3">
                {managers.map((m) => {
                  const hasAll = ALL_DELEGABLE_CAPS.every((c) => m.capabilities?.includes(c));
                  return (
                    <div key={m.id} className="p-4 rounded-xl border border-hairline bg-bg space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="text-xs font-semibold text-ink font-mono">{m.phone}</div>
                          <div className="t-micro text-ink-muted">
                            Active Warden · Added {formatDate(m.created_at, locale)}
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setMfaBootstrapManager({ id: m.id, phone: m.phone })}
                            className="t-micro font-semibold text-accent border border-accent/30 bg-accent-tint px-2.5 py-1 rounded-lg hover:bg-accent/15 flex items-center gap-1"
                          >
                            <KeyRound className="w-3 h-3" />
                            Issue MFA Token
                          </button>
                          {hasAll ? (
                            <span className="inline-flex items-center gap-1 t-micro font-semibold text-success bg-success-tint px-2 py-0.5 rounded-full">
                              <CheckCircle2 className="w-3 h-3" /> Full Access
                            </span>
                          ) : (
                            <button
                              onClick={() => updateCapsMutation.mutate({ managerId: m.id, grant: ALL_DELEGABLE_CAPS })}
                              disabled={updateCapsMutation.isPending}
                              className="t-micro font-semibold text-accent hover:underline flex items-center gap-1"
                            >
                              {updateCapsMutation.isPending ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                "Grant All Permissions"
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {ALL_DELEGABLE_CAPS.map((cap) => {
                          const isGranted = m.capabilities?.includes(cap);
                          return (
                            <span
                              key={cap}
                              className={`t-micro px-2 py-0.5 rounded-md font-mono ${
                                isGranted
                                  ? "bg-accent-tint text-accent font-semibold"
                                  : "bg-surface border border-hairline text-ink-muted line-through opacity-60"
                              }`}
                            >
                              {cap}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. Gamification Settings */}
      {tab === "gamification" && settings && (
        <div className="max-w-2xl bg-surface border border-hairline rounded-2xl p-6 space-y-5">
          <div className="border-b border-hairline pb-3">
            <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
              <Award className="w-4 h-4 text-accent" /> Gamification & Operational Budget Settings
            </h3>
            <p className="text-xs text-ink-muted mt-1">
              Configure points economics, monthly spend ceilings, and tariff parameters.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="facility-point-value" className="block t-label font-medium text-ink mb-1">{t("owner.facility.pointValuePaise")}</label>
              <input
                id="facility-point-value"
                type="number"
                value={settings.point_value_paise}
                onChange={(e) => setSettings({ ...settings, point_value_paise: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
              <span className="t-micro text-ink-muted">{t("owner.facility.pointValueNote")}</span>
            </div>

            <div>
              <label htmlFor="facility-monthly-budget" className="block t-label font-medium text-ink mb-1">{t("owner.facility.monthlyBudgetPaise")}</label>
              <input
                id="facility-monthly-budget"
                type="number"
                value={settings.monthly_budget_paise}
                onChange={(e) => setSettings({ ...settings, monthly_budget_paise: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="facility-earn-cap" className="block t-label font-medium text-ink mb-1">{t("owner.facility.maxEarnCap")}</label>
              <input
                id="facility-earn-cap"
                type="number"
                value={settings.earn_cap_per_tenant}
                onChange={(e) => setSettings({ ...settings, earn_cap_per_tenant: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="facility-rsvp-subcap" className="block t-label font-medium text-ink mb-1">{t("owner.facility.mealRsvpSubcap")}</label>
              <input
                id="facility-rsvp-subcap"
                type="number"
                value={settings.rsvp_sub_cap}
                onChange={(e) => setSettings({ ...settings, rsvp_sub_cap: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
            </div>

            <div>
              <label htmlFor="facility-cleanliness-threshold" className="block t-label font-medium text-ink mb-1">{t("owner.facility.cleanlinessThreshold")}</label>
              <input
                id="facility-cleanliness-threshold"
                type="number"
                value={settings.floor_bonus_threshold}
                onChange={(e) => setSettings({ ...settings, floor_bonus_threshold: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
              <span className="t-micro text-ink-muted">{t("owner.facility.cleanlinessMultiplierNote")}</span>
            </div>

            <div>
              <label htmlFor="facility-electricity-tariff" className="block t-label font-medium text-ink mb-1">{t("owner.facility.electricityTariff")}</label>
              <input
                id="facility-electricity-tariff"
                type="number"
                value={settings.electricity_tariff_paise}
                onChange={(e) => setSettings({ ...settings, electricity_tariff_paise: parseInt(e.target.value, 10) || 0 })}
                className="w-full px-3 py-2 bg-surface border border-border-control rounded-[10px] t-body-sm text-ink"
              />
            </div>
          </div>

          <button
            onClick={() => updateSettingsMutation.mutate()}
            disabled={updateSettingsMutation.isPending}
            className="w-full py-2.5 rounded-xl bg-accent text-accent-contrast font-semibold text-xs hover:bg-accent/90 disabled:opacity-50"
          >
            {updateSettingsMutation.isPending ? <Loader2 className="w-4 h-4 animate-spin mx-auto" /> : "Save Gamification Rules"}
          </button>
        </div>
      )}

      {/* 5. Payment Gateway */}
      {tab === "gateway" && (
        <PaymentGatewaySettingsCard propertyId={propertyId} />
      )}

      {/* Modals */}
      <AddPropertyModal
        isOpen={isAddPropertyOpen}
        onClose={() => setIsAddPropertyOpen(false)}
        onPropertyCreated={(newProp) => {
          setPropertyId(newProp.id);
          setMsg({
            type: "ok",
            text: `Property "${newProp.name}" created and switched successfully with room layout!`,
          });
        }}
      />

      <QuickLayoutModal
        isOpen={isQuickLayoutOpen}
        onClose={() => setIsQuickLayoutOpen(false)}
        propertyId={propertyId}
        propertyName={propertyList.find((p) => p.id === propertyId)?.name}
        startFloorNumber={
          floors.length > 0 ? Math.max(...floors.map((f) => f.floor_number)) + 1 : 1
        }
        onSuccess={() => {
          setMsg({ type: "ok", text: "Floors and rooms generated successfully!" });
        }}
      />
      <ManagerMfaBootstrapModal
        manager={mfaBootstrapManager}
        propertyId={propertyId}
        onClose={() => setMfaBootstrapManager(null)}
      />
    </div>
  );
};
