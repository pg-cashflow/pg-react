import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { useAuthMock, navigateMock } = vi.hoisted(() => ({
  useAuthMock: vi.fn(),
  navigateMock: vi.fn(),
}));

vi.mock("@/auth/context", () => ({
  useAuth: useAuthMock,
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

vi.mock("@tanstack/react-router", async () => {
  const actual = await vi.importActual<typeof import("@tanstack/react-router")>("@tanstack/react-router");
  return {
    ...actual,
    useNavigate: () => navigateMock,
    Outlet: () => <div data-testid="protected-shell">PLATFORM_SHELL</div>,
  };
});

vi.mock("@/components/layout/AppShell", () => ({
  AppShell: () => <div data-testid="protected-shell">OWNER_SHELL</div>,
}));
vi.mock("@/components/layout/TenantShell", () => ({
  TenantShell: () => <div data-testid="protected-shell">TENANT_SHELL</div>,
}));
vi.mock("@/components/layout/ManagerShell", () => ({
  ManagerShell: () => <div data-testid="protected-shell">MANAGER_SHELL</div>,
}));
vi.mock("@/routes/join", () => ({
  JoinWaitingPage: () => <div data-testid="protected-shell">JOIN_SHELL</div>,
}));

import {
  RequireJoin,
  RequireManager,
  RequireOwner,
  RequirePlatformOps,
  RequireTenant,
} from "@/router";

describe("C2-FE-03: role guards do not mount protected shells when !isAuthenticated", () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    navigateMock.mockReset();
    useAuthMock.mockReset();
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

  const cases = [
    {
      name: "RequireOwner",
      Comp: RequireOwner,
      auth: { isAuthenticated: false, isLoading: false, role: "owner", isPendingJoin: false },
    },
    {
      name: "RequireTenant",
      Comp: RequireTenant,
      auth: { isAuthenticated: false, isLoading: false, role: "tenant", isPendingJoin: false },
    },
    {
      name: "RequireManager",
      Comp: RequireManager,
      auth: { isAuthenticated: false, isLoading: false, role: "manager", isPendingJoin: false },
    },
    {
      name: "RequirePlatformOps",
      Comp: RequirePlatformOps,
      auth: { isAuthenticated: false, isLoading: false, role: "platform_ops", isPendingJoin: false },
    },
    {
      name: "RequireJoin",
      Comp: RequireJoin,
      auth: { isAuthenticated: false, isLoading: false, role: "tenant", isPendingJoin: true },
    },
  ];

  for (const tc of cases) {
    it(`${tc.name} does not render protected shell when !isAuthenticated (e.g. mfaPending)`, async () => {
      useAuthMock.mockReturnValue(tc.auth);
      await act(async () => {
        root.render(<tc.Comp />);
        await Promise.resolve();
      });
      expect(container.querySelector('[data-testid="protected-shell"]')).toBeNull();
      expect(navigateMock).toHaveBeenCalledWith({ to: "/landing", replace: true });
    });
  }
});
