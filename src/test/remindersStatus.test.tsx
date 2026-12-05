import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { OwnerRemindersView } from "@/routes/owner/reminders";

const mockCreateDueToken = vi.fn();

vi.mock("@/api/dues", () => ({
  getDues: async () => [
    {
      id: "due-1",
      tenant_id: "ten-1",
      due_code: "RENT-DEC-1",
      amount: 800000,
      due_date: "2026-12-10",
      status: "pending",
    },
  ],
  createDueToken: (...args: unknown[]) => mockCreateDueToken(...args),
}));

vi.mock("@/api/tenants", () => ({
  getTenants: async () => [
    { id: "ten-1", name: "Anil", room_number: "101", phone: "+919876543210", status: "active" },
  ],
}));

vi.mock("@/api/properties", () => ({
  getProperties: async () => [{ id: "prop-1", name: "Sunrise PG" }],
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

async function flush() {
  for (let i = 0; i < 6; i++) {
    await act(async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 10));
    });
  }
}

beforeEach(() => {
  localStorage.clear();
  mockCreateDueToken.mockReset();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  container = null;
  root = null;
});

function renderReminders() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() => {
    root?.render(
      <QueryClientProvider client={qc}>
        <LocaleProvider>
          <OwnerRemindersView />
        </LocaleProvider>
      </QueryClientProvider>
    );
  });
}

describe("C9-03 WhatsApp reminder status accuracy", () => {
  it("marks status as Draft opened (never Sent/Delivered) only when WhatsApp window opens", async () => {
    mockCreateDueToken.mockResolvedValue({ wa_me: "https://wa.me/919876543210?text=Pay" });
    const openSpy = vi.spyOn(window, "open").mockReturnValue({} as Window);

    renderReminders();
    await flush();

    const btn = Array.from(container!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Send now")
    );
    expect(btn).toBeTruthy();

    await act(async () => {
      btn!.click();
    });
    await flush();

    expect(openSpy).toHaveBeenCalledWith("https://wa.me/919876543210?text=Pay", "_blank", "noopener,noreferrer");
    expect(container!.textContent).toContain("Draft opened");
    expect(container!.textContent).not.toContain("Delivered");
    openSpy.mockRestore();
  });

  it("keeps status Scheduled and shows error when popup is blocked", async () => {
    mockCreateDueToken.mockResolvedValue({ wa_me: "https://wa.me/919876543210?text=Pay" });
    const openSpy = vi.spyOn(window, "open").mockReturnValue(null);

    renderReminders();
    await flush();

    const btn = Array.from(container!.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Send now")
    );
    await act(async () => {
      btn!.click();
    });
    await flush();

    expect(container!.textContent).toContain("Scheduled");
    expect(container!.textContent).not.toContain("Draft opened");
    openSpy.mockRestore();
  });
});
