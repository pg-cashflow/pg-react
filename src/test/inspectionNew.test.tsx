import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocaleProvider } from "@/i18n";
import { InspectionNewView } from "@/routes/manager/inspection-new";

const mockSetAction = vi.fn();

vi.mock("@tanstack/react-router", () => ({
  useNavigate: () => vi.fn(),
}));

vi.mock("@/auth/context", () => ({
  useAuth: () => ({
    user: { property_id: "prop-1" },
  }),
}));

vi.mock("@/components/layout/ManagerShell", () => ({
  useManagerAction: () => mockSetAction,
}));

vi.mock("@/api/gamification", () => ({
  listOwnerRooms: vi.fn().mockResolvedValue({ rooms: [{ id: "room-1", number: "101" }] }),
  listOwnerFloors: vi.fn().mockResolvedValue({ floors: [{ id: "floor-1", name: "Floor 1" }] }),
  submitManagerInspection: vi.fn().mockResolvedValue({ inspection: { id: "insp-1" } }),
}));

vi.mock("@/lib/imageValidation", () => ({
  validateAndProcessImage: vi.fn().mockResolvedValue(new File(["png"], "fail.png", { type: "image/png" })),
}));

describe("UX-01: Manager failed inspection photo requirement", () => {
  let container: HTMLDivElement;
  let root: Root;
  let queryClient: QueryClient;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    mockSetAction.mockReset();
    URL.createObjectURL = vi.fn(() => "blob:preview");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("blocks advancing on failed item with notes only, and enables advancing once a valid photo is attached", async () => {
    await act(async () => {
      root.render(
        <LocaleProvider>
          <QueryClientProvider client={queryClient}>
            <InspectionNewView />
          </QueryClientProvider>
        </LocaleProvider>
      );
    });

    // Step 0: select Common Bathroom so scope is ready, then advance to Item 1.
    const commonBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.toLowerCase().includes("common bathroom")
    );
    expect(commonBtn).toBeTruthy();
    await act(async () => {
      commonBtn!.click();
    });

    const latestScopeAction = mockSetAction.mock.calls.at(-1)?.[0];
    expect(latestScopeAction?.disabled).toBe(false);
    await act(async () => {
      latestScopeAction.onClick();
    });

    // Step 1: mark item as Fail.
    const failBtn = Array.from(container.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("Fail")
    );
    expect(failBtn).toBeTruthy();
    await act(async () => {
      failBtn!.click();
    });

    // Notes should be labeled Optional, and Next must still be disabled without a photo.
    expect(container.textContent).toContain("Failure Notes (Optional)");
    expect(mockSetAction.mock.calls.at(-1)?.[0]?.disabled).toBe(true);

    // Entering notes alone must NOT enable Next.
    const textarea = container.querySelector("textarea")!;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!;
      setter.call(textarea, "Mattress torn");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(mockSetAction.mock.calls.at(-1)?.[0]?.disabled).toBe(true);

    // Attaching a valid photo enables Next.
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(["img"], "evidence.png", { type: "image/png" });
    await act(async () => {
      Object.defineProperty(fileInput, "files", { value: [file], configurable: true });
      fileInput.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(mockSetAction.mock.calls.at(-1)?.[0]?.disabled).toBe(false);
  });
});
