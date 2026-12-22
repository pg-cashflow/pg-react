import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FormField, formControlClassName } from "./FormField";

describe("FormField primitive accessibility regressions", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => {
      root.unmount();
    });
    container.remove();
  });

  it("associates label htmlFor, hint aria-describedby, and required semantics", async () => {
    await act(async () => {
      root.render(
        <FormField label="UTR number" hint="12-digit bank reference" required>
          {(props) => (
            <input
              {...props}
              type="text"
              className={formControlClassName(false)}
            />
          )}
        </FormField>
      );
    });

    const label = container.querySelector("label")!;
    const input = container.querySelector("input")!;
    expect(label.getAttribute("for")).toBe(input.id);
    expect(input.required).toBe(true);
    expect(input.getAttribute("aria-invalid")).toBeNull();

    const describedBy = input.getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)?.textContent).toBe("12-digit bank reference");
    expect(input.className).toContain("border-border-control");
    expect(input.className).toContain("min-h-[44px]");
  });

  it("links inline error alert and marks aria-invalid when error is present", async () => {
    await act(async () => {
      root.render(
        <FormField
          label="Monthly rent"
          hint="Amount in rupees"
          error="Enter a valid amount"
        >
          {(props) => (
            <input
              {...props}
              type="number"
              className={formControlClassName(Boolean(props["aria-invalid"]))}
            />
          )}
        </FormField>
      );
    });

    const input = container.querySelector("input")!;
    const alert = container.querySelector('[role="alert"]')!;
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(alert.textContent).toBe("Enter a valid amount");
    expect(input.getAttribute("aria-describedby")).toContain(alert.id);
    expect(input.className).toContain("border-danger");
  });
});
