import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/api/client";
import {
  ManagerCapabilitiesProvider,
  RequireManagerCapability,
  useManagerCapabilities,
} from "../ManagerCapabilityContext";

const mockAuthUser = {
  id: "u1",
  role: "manager" as "manager" | "owner",
  property_id: "prop-a",
  name: "Test User",
};

vi.mock("@/auth/context", () => ({
  useAuth: () => ({ user: mockAuthUser, logout: vi.fn() }),
}));

const getManagerCapabilitiesMock = vi.fn();
vi.mock("@/api/gamification", () => ({
  getManagerCapabilities: (...args: unknown[]) => getManagerCapabilitiesMock(...args),
}));

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await new Promise((r) => setTimeout(r, 5));
    });
  }
}

describe("ManagerCapabilitiesProvider & RequireManagerCapability", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthUser.role = "manager";
    mockAuthUser.property_id = "prop-a";
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  function renderWithQuery(ui: React.ReactElement) {
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    act(() => {
      root.render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
    });
  }

  it("blocks unauthorized direct-route child from mounting", async () => {
    getManagerCapabilitiesMock.mockResolvedValue({
      capabilities: ["kitchen.headcount"],
      is_owner: false,
    });
    const childMount = vi.fn();
    const Child = () => {
      childMount();
      return <div>Protected Content</div>;
    };

    renderWithQuery(
      <ManagerCapabilitiesProvider>
        <RequireManagerCapability anyOf={["inspections.write"]}>
          <Child />
        </RequireManagerCapability>
      </ManagerCapabilitiesProvider>
    );
    await flush();

    expect(container.textContent).toContain("Access restricted");
    expect(childMount).not.toHaveBeenCalled();
  });

  it("allows Owner bypass even with empty capabilities list", async () => {
    mockAuthUser.role = "owner";
    getManagerCapabilitiesMock.mockResolvedValue({
      capabilities: [],
      is_owner: true,
    });

    renderWithQuery(
      <ManagerCapabilitiesProvider>
        <RequireManagerCapability anyOf={["meters.write"]}>
          <div>Meters Allowed</div>
        </RequireManagerCapability>
      </ManagerCapabilitiesProvider>
    );
    await flush();

    expect(container.textContent).toContain("Meters Allowed");
  });

  it("refreshes capabilities ONLY on 403 auth.capabilityDenied, not auth.noPropertyScope", async () => {
    getManagerCapabilitiesMock.mockResolvedValue({
      capabilities: ["kitchen.headcount"],
      is_owner: false,
    });

    const Trigger: React.FC<{ err: ApiError; label: string }> = ({ err, label }) => {
      const { handleCapabilityError } = useManagerCapabilities();
      return (
        <button type="button" onClick={() => handleCapabilityError(err)}>
          {label}
        </button>
      );
    };

    renderWithQuery(
      <ManagerCapabilitiesProvider>
        <Trigger err={new ApiError(403, "no scope", "auth.noPropertyScope")} label="NoScope" />
        <Trigger err={new ApiError(403, "denied", "auth.capabilityDenied")} label="CapDenied" />
      </ManagerCapabilitiesProvider>
    );
    await flush();
    expect(getManagerCapabilitiesMock).toHaveBeenCalledTimes(1);

    const buttons = container.querySelectorAll("button");
    await act(async () => {
      buttons[0].click();
    });
    await flush();
    expect(getManagerCapabilitiesMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      buttons[1].click();
    });
    await flush();
    expect(getManagerCapabilitiesMock).toHaveBeenCalledTimes(2);
  });
});
