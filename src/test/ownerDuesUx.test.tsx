import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { DuesView } from "@/routes/owner/dues";

const mockMarkCashPaid = vi.fn();
const mockWaiveDue = vi.fn();
const mockMatchDue = vi.fn();

const sampleDue = {
  id: "due-1",
  tenant_id: "ten-1",
  due_code: "DUE-101",
  amount: 850000,
  due_date: "2026-12-05",
  status: "pending",
};

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

vi.mock("@tanstack/react-virtual", () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        start: index * 64,
        end: (index + 1) * 64,
        size: 64,
      })),
    getTotalSize: () => count * 64,
    measureElement: vi.fn(),
  }),
}));

vi.mock("@/api/dues", () => ({
  getDues: vi.fn(() => Promise.resolve([sampleDue])),
  markCashPaid: (...args: unknown[]) => mockMarkCashPaid(...args),
  waiveDue: (...args: unknown[]) => mockWaiveDue(...args),
  matchDue: (...args: unknown[]) => mockMatchDue(...args),
  createDueToken: vi.fn(),
  getDueQR: vi.fn(),
}));

vi.mock("@/api/tenants", () => ({
  getTenants: vi.fn(() => Promise.resolve([{ id: "ten-1", name: "Ravi Kumar" }])),
}));

vi.mock("@/api/payments", () => ({
  getPayments: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/api/properties", () => ({
  getProperties: vi.fn(() => Promise.resolve([])),
}));

vi.mock("@/api/pay", () => ({
  getOwnerDuePay: vi.fn(),
}));

async function flush() {
  await act(async () => {
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("Owner DuesView UX fixes (findings 2-5)", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    mockMarkCashPaid.mockReset();
    mockWaiveDue.mockReset();
    mockMatchDue.mockReset();
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
    queryClient.clear();
  });

  async function renderDues() {
    await act(async () => {
      root.render(
        <QueryClientProvider client={queryClient}>
          <LocaleProvider>
            <DuesView />
          </LocaleProvider>
        </QueryClientProvider>
      );
    });
    await flush();
  }

  it("associates the cash amount label with its input via htmlFor/id", async () => {
    await renderDues();
    const cashBtn = container.querySelector<HTMLButtonElement>('button[title="Record Cash Payment"]');
    expect(cashBtn).not.toBeNull();

    await act(async () => {
      cashBtn!.click();
    });

    const label = container.querySelector<HTMLLabelElement>('label[for="dues-cash-amount"]');
    const input = container.querySelector<HTMLInputElement>("#dues-cash-amount");
    expect(label).not.toBeNull();
    expect(input).not.toBeNull();
    expect(input?.readOnly).toBe(true);
    expect(input?.value).toBe("8500");
  });

  it("shows aria-busy without disabled opacity while recording cash, then shows server-confirmed status notice", async () => {
    let resolveMutation!: () => void;
    mockMarkCashPaid.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolveMutation = resolve;
        })
    );

    await renderDues();
    const cashBtn = container.querySelector<HTMLButtonElement>('button[title="Record Cash Payment"]')!;
    await act(async () => {
      cashBtn.click();
    });

    // Submit the cash form -> opens ConfirmDialog
    const formSubmit = container.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
    await act(async () => {
      formSubmit.click();
    });

    // Click Confirm in ConfirmDialog
    const dialogs = Array.from(container.querySelectorAll('[role="dialog"]'));
    const confirmDialog = dialogs[dialogs.length - 1];
    const confirmButtons = Array.from(confirmDialog.querySelectorAll<HTMLButtonElement>("button"));
    await act(async () => {
      confirmButtons[confirmButtons.length - 1].click();
    });

    // While pending: no speculative success notice yet
    expect(container.querySelector('[role="status"]')).toBeNull();

    // Primary button in cash dialog is aria-busy, not disabled, and shows action-specific label
    const busySubmit = container.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
    expect(busySubmit.getAttribute("aria-busy")).toBe("true");
    expect(busySubmit.disabled).toBe(false);
    expect(busySubmit.textContent).toContain("Recording…");

    // Duplicate click while pending is ignored
    await act(async () => {
      busySubmit.click();
    });
    expect(mockMarkCashPaid).toHaveBeenCalledTimes(1);

    // Resolve server mutation -> confirmation notice appears
    await act(async () => {
      resolveMutation();
      await Promise.resolve();
    });
    await flush();

    const status = container.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(status?.textContent).toContain("Cash payment recorded.");
  });

  it("isolates dialog errors so a cash failure preserves notes and never bleeds into the waive dialog or page", async () => {
    mockMarkCashPaid.mockRejectedValueOnce(new Error("Ledger locked"));

    await renderDues();
    const cashBtn = container.querySelector<HTMLButtonElement>('button[title="Record Cash Payment"]')!;
    await act(async () => {
      cashBtn.click();
    });

    // Enter a note
    const noteInput = container.querySelector<HTMLInputElement>("#dues-cash-note")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(noteInput, "Receipt #42");
      noteInput.dispatchEvent(new Event("input", { bubbles: true }));
    });

    // Submit and confirm
    const formSubmit = container.querySelector<HTMLButtonElement>('form button[type="submit"]')!;
    await act(async () => {
      formSubmit.click();
    });
    const dialogs = Array.from(container.querySelectorAll('[role="dialog"]'));
    const confirmButtons = Array.from(dialogs[dialogs.length - 1].querySelectorAll<HTMLButtonElement>("button"));
    await act(async () => {
      confirmButtons[confirmButtons.length - 1].click();
    });
    await flush();

    // Error appears inside cash dialog and entered note is preserved
    const alerts = Array.from(container.querySelectorAll('[role="alert"]'));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].textContent).toContain("Ledger locked");
    expect(container.querySelector<HTMLInputElement>("#dues-cash-note")?.value).toBe("Receipt #42");

    // Close cash dialog and open waive dialog -> no stale error bleeds over
    const cancelBtn = Array.from(container.querySelectorAll<HTMLButtonElement>('[role="dialog"] button')).find(
      (b) => b.textContent?.trim() === "Cancel"
    )!;
    await act(async () => {
      cancelBtn.click();
    });
    expect(container.querySelector('[role="alert"]')).toBeNull();

    const waiveBtn = container.querySelector<HTMLButtonElement>('button[title="Waive Due"]')!;
    await act(async () => {
      waiveBtn.click();
    });
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });
});
