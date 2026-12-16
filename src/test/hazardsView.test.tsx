import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HazardsView } from "@/routes/manager/hazards";

const listManagerHazardsMock = vi.fn();
const resolveManagerHazardMock = vi.fn();

vi.mock("@/auth/context", () => ({
  useAuth: () => ({ user: { id: "mgr-1", role: "manager", property_id: "prop-1" } }),
}));

vi.mock("@/components/layout/ManagerShell", () => ({
  useManagerAction: () => vi.fn(),
}));

vi.mock("@/api/gamification", () => ({
  listManagerHazards: (...args: unknown[]) => listManagerHazardsMock(...args),
  resolveManagerHazard: (...args: unknown[]) => resolveManagerHazardMock(...args),
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function flush() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

function renderHazards() {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  act(() => {
    root!.render(
      <QueryClientProvider client={qc}>
        <HazardsView />
      </QueryClientProvider>
    );
  });
}

describe("U-01 HazardsView resolution guard", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    listManagerHazardsMock.mockResolvedValue([
      {
        id: "hz-1",
        property_id: "prop-1",
        category: "electrical",
        description: "Exposed wire",
        status: "open",
        created_at: "2026-12-16T10:00:00Z",
      },
    ]);
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    if (container && document.body.contains(container)) container.remove();
    container = null;
    root = null;
  });

  it("disables button while pending and prevents duplicate concurrent submissions", async () => {
    let resolvePromise!: () => void;
    resolveManagerHazardMock.mockImplementation(
      () => new Promise<void>((res) => { resolvePromise = res; })
    );

    renderHazards();
    await flush();
    await flush();

    const btn = container!.querySelector("button")!;
    expect(btn).toBeTruthy();

    act(() => {
      btn.click();
    });
    await flush();

    expect(btn.disabled).toBe(true);
    act(() => {
      btn.click();
    });
    expect(resolveManagerHazardMock).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolvePromise();
    });
  });

  it("renders error feedback if resolution fails", async () => {
    resolveManagerHazardMock.mockRejectedValue(new Error("Hazard already resolved"));

    renderHazards();
    await flush();
    await flush();

    const btn = container!.querySelector("button")!;
    act(() => {
      btn.click();
    });
    await flush();
    await flush();

    const alert = container!.querySelector('[role="alert"]');
    expect(alert?.textContent).toMatch(/hazard already resolved/i);
  });
});
