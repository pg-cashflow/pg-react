import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import {
  router,
  RequireManager,
  RequireOwner,
  RequireTenant,
  RequirePlatformOps,
  RequireJoin,
  RequireActivation,
  AuthRedirect,
} from "../router";
import * as authContext from "../auth/context";

// Mock router navigation hooks
const mockNavigate = vi.fn();
let mockPathname = "/";

vi.mock("@tanstack/react-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-router")>();
  return {
    ...actual,
    Outlet: () => <div data-testid="outlet">Outlet</div>,
    useNavigate: () => mockNavigate,
    useRouterState: ({ select }: { select?: (s: any) => any } = {}) => {
      const state = { location: { pathname: mockPathname } };
      return select ? select(state) : state;
    },
  };
});

// Mock layouts & views with named exports matching router.tsx imports
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: () => <div data-testid="app-shell">AppShell</div>,
}));
vi.mock("@/components/layout/TenantShell", () => ({
  TenantShell: () => <div data-testid="tenant-shell">TenantShell</div>,
}));
vi.mock("@/components/layout/ManagerShell", () => ({
  ManagerShell: () => <div data-testid="manager-shell">ManagerShell</div>,
}));
vi.mock("@/components/layout/AppLoadingScreen", () => ({
  AppLoadingScreen: () => <div data-testid="loading-screen">Loading...</div>,
}));
vi.mock("@/routes/join", () => ({
  JoinWaitingPage: () => <div data-testid="join-waiting">JoinWaitingPage</div>,
}));
vi.mock("@/routes/activation", () => ({
  ActivationPage: () => <div data-testid="activation-page">ActivationCelebration</div>,
}));
vi.mock("@/routes/landing", () => ({
  LandingPage: () => <div data-testid="landing-page">LandingPage</div>,
}));

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  vi.clearAllMocks();
  mockPathname = "/";
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  if (root) {
    act(() => {
      root!.unmount();
    });
  }
  if (container) {
    container.remove();
  }
  container = null;
  root = null;
});

describe("Router Configuration", () => {
  it("initializes router with defaultPreload: 'intent' and scrollRestoration: true", () => {
    expect(router.options.defaultPreload).toBe("intent");
    expect(router.options.scrollRestoration).toBe(true);
  });
});

describe("RequireManager Guard", () => {
  it("permits manager role to access ManagerShell", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "manager",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireManager />);
    });

    expect(container?.querySelector("[data-testid='manager-shell']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("permits owner role to access ManagerShell (dual-role access per HANDOFF.md)", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "owner",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireManager />);
    });

    expect(container?.querySelector("[data-testid='manager-shell']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated user to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireManager />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
  });

  it("redirects tenant role to /tenant with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "tenant",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireManager />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/tenant", replace: true });
  });
});

describe("RequireOwner Guard", () => {
  it("permits owner role to access AppShell", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "owner",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireOwner />);
    });

    expect(container?.querySelector("[data-testid='app-shell']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("redirects manager to /manager/kitchen with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "manager",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireOwner />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/manager/kitchen", replace: true });
  });

  it("redirects unauthenticated to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireOwner />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
  });
});

describe("RequireTenant Guard", () => {
  it("permits allocated tenant to access TenantShell", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "tenant",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireTenant />);
    });

    expect(container?.querySelector("[data-testid='tenant-shell']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("redirects pending tenant to /join with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "tenant",
      isPendingJoin: true,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireTenant />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/join", replace: true });
  });

  it("redirects unauthenticated user to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireTenant />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
  });
});

describe("RequireActivation Guard", () => {
  it("renders ActivationPage when authenticated", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "tenant",
      isPendingJoin: false,
      justActivated: true,
    } as any);

    await act(async () => {
      root!.render(<RequireActivation />);
    });

    expect(container?.querySelector("[data-testid='activation-page']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it("redirects unauthenticated user to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(<RequireActivation />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
  });
});

describe("Landing Route AuthRedirect", () => {
  it("redirects authenticated owner visiting /landing to /owner/dashboard with replace: true", async () => {
    mockPathname = "/landing";
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "owner",
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(
        <AuthRedirect>
          <div data-testid="child-content">Landing</div>
        </AuthRedirect>
      );
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/owner/dashboard", replace: true });
  });

  it("renders children when user is unauthenticated", async () => {
    mockPathname = "/landing";
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
      isPendingJoin: false,
      justActivated: false,
    } as any);

    await act(async () => {
      root!.render(
        <AuthRedirect>
          <div data-testid="child-content">Landing</div>
        </AuthRedirect>
      );
    });

    expect(container?.querySelector("[data-testid='child-content']")).not.toBeNull();
    expect(mockNavigate).not.toHaveBeenCalled();
  });
});

describe("Feature routes and redirect aliases", () => {
  it("registers essential feature aliases in the router tree", () => {
    const paths = Object.keys(router.routesByPath);
    expect(paths).toContain("/owner/join-requests");
    expect(paths).toContain("/owner/payment-reports");
    expect(paths).toContain("/owner/finance/tie-out");
    expect(paths).toContain("/owner/tie-out");
    expect(paths).toContain("/owner/hazards");
    expect(paths).toContain("/owner/inspections");
    expect(paths).toContain("/owner/kyc-queue");
    expect(paths).toContain("/owner/billing");
    expect(paths).toContain("/owner/settings");
    expect(paths).toContain("/tenant/me");
    expect(paths).toContain("/tenant/points");
    expect(paths).toContain("/tenant/kyc");
    expect(paths).toContain("/dashboard");
    expect(paths).toContain("/join-requests");
  });

  it("owner /join-requests redirect hook redirects to /owner/joins", () => {
    const route = router.routesByPath["/owner/join-requests"];
    expect(route).toBeDefined();
    expect(route.options.beforeLoad).toBeDefined();

    try {
      (route.options.beforeLoad as any)({});
      expect.fail("Expected beforeLoad to throw redirect");
    } catch (err: any) {
      expect(err?.options?.to || err?.to || err?.href).toBe("/owner/joins");
    }
  });

  it("owner /payment-reports redirect hook redirects to /owner/reports", () => {
    const route = router.routesByPath["/owner/payment-reports"];
    expect(route).toBeDefined();
    expect(route.options.beforeLoad).toBeDefined();

    try {
      (route.options.beforeLoad as any)({});
      expect.fail("Expected beforeLoad to throw redirect");
    } catch (err: any) {
      expect(err?.options?.to).toBe("/owner/reports");
    }
  });

  it("tenant /me redirect hook redirects to /tenant", () => {
    const route = router.routesByPath["/tenant/me"];
    expect(route).toBeDefined();
    expect(route.options.beforeLoad).toBeDefined();

    try {
      (route.options.beforeLoad as any)({});
      expect.fail("Expected beforeLoad to throw redirect");
    } catch (err: any) {
      expect(err?.options?.to).toBe("/tenant");
    }
  });
});

describe("RequirePlatformOps Guard (C2-AUTH-002)", () => {
  it("redirects unauthenticated user to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      role: null,
    } as any);

    await act(async () => {
      root!.render(<RequirePlatformOps />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
    expect(container?.querySelector("[data-testid='loading-screen']")).not.toBeNull();
  });

  it("redirects non-platform_ops role to /denied with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "owner",
    } as any);

    await act(async () => {
      root!.render(<RequirePlatformOps />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/denied", replace: true });
    expect(container?.querySelector("[data-testid='loading-screen']")).not.toBeNull();
  });

  it("renders outlet when role is platform_ops", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      role: "platform_ops",
    } as any);

    await act(async () => {
      root!.render(<RequirePlatformOps />);
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(container?.querySelector("[data-testid='loading-screen']")).toBeNull();
  });
});

describe("RequireJoin Guard (C2-AUTH-002)", () => {
  it("redirects unauthenticated user to /landing with replace: true", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      isPendingJoin: false,
      role: null,
    } as any);

    await act(async () => {
      root!.render(<RequireJoin />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/landing", replace: true });
  });

  it("redirects owner to /owner/dashboard and manager to /manager/kitchen", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isPendingJoin: false,
      role: "owner",
    } as any);

    await act(async () => {
      root!.render(<RequireJoin />);
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/owner/dashboard", replace: true });

    mockNavigate.mockClear();
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isPendingJoin: false,
      role: "manager",
    } as any);

    await act(async () => {
      root!.render(<RequireJoin />);
    });
    expect(mockNavigate).toHaveBeenCalledWith({ to: "/manager/kitchen", replace: true });
  });

  it("redirects allocated tenant (isPendingJoin=false) to /tenant", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isPendingJoin: false,
      role: "tenant",
    } as any);

    await act(async () => {
      root!.render(<RequireJoin />);
    });

    expect(mockNavigate).toHaveBeenCalledWith({ to: "/tenant", replace: true });
  });

  it("renders JoinWaitingPage when pending tenant (isPendingJoin=true)", async () => {
    vi.spyOn(authContext, "useAuth").mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      isPendingJoin: true,
      role: "tenant",
    } as any);

    await act(async () => {
      root!.render(<RequireJoin />);
    });

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(container?.querySelector("[data-testid='join-waiting']")).not.toBeNull();
  });
});
