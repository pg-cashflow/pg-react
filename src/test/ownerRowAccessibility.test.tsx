import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { DueTableRow } from "@/routes/owner/dues";
import type { Due } from "@pg/types";

vi.mock("@tanstack/react-router", () => ({
  Link: ({ children, to, ...props }: { children: React.ReactNode; to: string }) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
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

describe("C9-05 Owner due row keyboard accessibility", () => {
  it("focuses with tabIndex=0, exposes aria-selected, and activates on Enter and Space", () => {
    const onSelect = vi.fn();
    const due = {
      id: "due-1",
      due_code: "DUE-001",
      amount: 500000,
      due_date: "2026-12-05",
      status: "pending",
    } as unknown as Due;

    act(() => {
      root?.render(
        <table>
          <tbody>
            <DueTableRow
              due={due}
              isSelected={true}
              tenantName="Ravi Kumar"
              locale="en-IN"
              t={(k) => String(k)}
              onSelect={onSelect}
              onShowQR={vi.fn()}
              onOpenPay={vi.fn()}
              onOpenMatch={vi.fn()}
              onOpenWaive={vi.fn()}
              rowRef={vi.fn()}
            />
          </tbody>
        </table>
      );
    });

    const row = container?.querySelector("tr");
    expect(row).not.toBeNull();
    expect(row?.getAttribute("tabindex")).toBe("0");
    expect(row?.getAttribute("aria-selected")).toBe("true");

    act(() => {
      row?.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledTimes(1);

    act(() => {
      row?.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true }));
    });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });
});
