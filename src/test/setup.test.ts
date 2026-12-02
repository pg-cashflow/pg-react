import { describe, expect, it } from "vitest";

describe("test environment storage setup", () => {
  it("binds globalThis.localStorage and sessionStorage to jsdom storage", () => {
    const jsdomWindow = (globalThis as unknown as { jsdom?: { window?: Window } }).jsdom?.window;
    expect(jsdomWindow).toBeDefined();
    expect(globalThis.localStorage).toBe(jsdomWindow?.localStorage);
    expect(globalThis.sessionStorage).toBe(jsdomWindow?.sessionStorage);
    globalThis.localStorage.setItem("setup-probe", "ok");
    expect(globalThis.localStorage.getItem("setup-probe")).toBe("ok");
  });
});
