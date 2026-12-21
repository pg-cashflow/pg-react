import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getAppCheckTokenMock } = vi.hoisted(() => ({
  getAppCheckTokenMock: vi.fn().mockResolvedValue("appcheck-test-token-123"),
}));

vi.mock("@/lib/firebase", () => ({
  getAppCheckToken: getAppCheckTokenMock,
}));

import { apiUpload } from "@/api/client";
import { setAccessToken } from "@/auth/tokenStore";

class FakeXMLHttpRequest {
  static instances: FakeXMLHttpRequest[] = [];
  headers: Record<string, string> = {};
  withCredentials = false;
  timeout = 0;
  status = 200;
  responseText = JSON.stringify({ ok: true });
  upload = { addEventListener: vi.fn() };
  onload: (() => void) | null = null;
  onloadend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  listeners: Record<string, Array<() => void>> = {};

  constructor() {
    FakeXMLHttpRequest.instances.push(this);
  }
  open = vi.fn();
  abort = vi.fn();
  setRequestHeader(key: string, value: string) {
    this.headers[key] = value;
  }
  addEventListener(event: string, cb: () => void) {
    (this.listeners[event] ||= []).push(cb);
  }
  send() {
    queueMicrotask(() => {
      this.onload?.();
      this.onloadend?.();
      for (const cb of this.listeners["load"] || []) cb();
    });
  }
}

describe("C2-FE-02: apiUpload attaches X-Firebase-AppCheck header", () => {
  const origXHR = globalThis.XMLHttpRequest;

  beforeEach(() => {
    FakeXMLHttpRequest.instances = [];
    getAppCheckTokenMock.mockClear();
    vi.stubEnv("VITE_FIREBASE_APPCHECK_KEY", "test-appcheck-key");
    setAccessToken("access-tok-upload", false);
    globalThis.XMLHttpRequest = FakeXMLHttpRequest as unknown as typeof XMLHttpRequest;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    globalThis.XMLHttpRequest = origXHR;
    setAccessToken(null, false);
  });

  it("includes X-Firebase-AppCheck and Authorization headers on XHR upload", async () => {
    const fd = new FormData();
    fd.append("file", new Blob(["hello"], { type: "text/plain" }), "hello.txt");

    const res = await apiUpload<{ ok: boolean }>("/owner/upload", fd);
    expect(res).toEqual({ ok: true });
    expect(getAppCheckTokenMock).toHaveBeenCalledTimes(1);
    expect(FakeXMLHttpRequest.instances).toHaveLength(1);
    const xhr = FakeXMLHttpRequest.instances[0];
    expect(xhr.headers["X-Firebase-AppCheck"]).toBe("appcheck-test-token-123");
    expect(xhr.headers["Authorization"]).toBe("Bearer access-tok-upload");
  });
});
