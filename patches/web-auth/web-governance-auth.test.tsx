import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import http from "node:http";
import type { AddressInfo } from "node:net";

// This is a real HTTP auth boundary. Cookie-only requests get the same 401 as
// the Supabase deployment; only the external session provider is substituted.
const fixture = vi.hoisted(() => ({ base: "", token: "synthetic-web-session" as string | null, admin: true }));
vi.mock("@/lib/apiBase", () => ({ API_BASE: fixture.base, apiUrl: (p: string) => `${fixture.base}${p}` }));
vi.mock("@/lib/localMode", () => ({ IS_LOCAL_MODE: false, LOCAL_TOKEN: "local-fixture" }));
vi.mock("@/lib/supabase", () => ({
    supabase: { auth: { getSession: async () => ({ data: { session: fixture.token ? { access_token: fixture.token } : null } }) } },
}));
vi.mock("@/app/hooks/useSelectedModel", () => ({ useSelectedModel: () => ["gpt-6.2-astra", () => {}] }));

const requests: { path: string; authenticated: boolean; status: number }[] = [];
const server = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", "http://fixture").pathname;
    const authenticated = req.headers.authorization === "Bearer synthetic-web-session";
    let status = authenticated ? 200 : 401;
    if (authenticated && !fixture.admin && /\/api\/(security|audit)\//.test(pathname)) status = 403;
    requests.push({ path: pathname, authenticated, status });
    res.setHeader("Content-Type", "application/json");
    res.statusCode = status;
    if (status !== 200) {
        res.end(JSON.stringify({ detail: status === 401 ? "Missing or invalid Authorization header" : "Admin role required" }));
    } else if (pathname.endsWith("/api/config/egress")) {
        res.end(JSON.stringify({ us_providers: { allowed: true }, privileged_cloud: { allowed: false }, local_model_configured: false }));
    } else if (pathname.endsWith("/api/security/mcp-status")) {
        res.end(JSON.stringify({
            gateway: { mode: "enforce", active: true, last_startup_scan: null },
            audit_summary_24h: { decisions_total: 2, by_action: { audit: 2, denied: 0, human_review: 0 } },
        }));
    } else if (pathname.endsWith("/api/audit/log")) {
        res.end(JSON.stringify({ events: [{ id: 7, event_type: "llm_route" }], next_cursor: null }));
    } else {
        res.end(JSON.stringify({ ok: true }));
    }
});

let PerimeterBar: typeof import("./perimeter-bar").PerimeterBar;
let EgressConfigBanner: typeof import("./egress-config-banner").EgressConfigBanner;
let useAuditLog: typeof import("@/hooks/useAuditLog").useAuditLog;
let authenticatedFetch: typeof import("@/lib/authenticatedFetch").authenticatedFetch;

beforeAll(async () => {
    await new Promise<void>(resolve => { server.listen(0, "127.0.0.1", resolve); });
    fixture.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/backend`;
    ({ PerimeterBar } = await import("./perimeter-bar"));
    ({ EgressConfigBanner } = await import("./egress-config-banner"));
    ({ useAuditLog } = await import("@/hooks/useAuditLog"));
    ({ authenticatedFetch } = await import("@/lib/authenticatedFetch"));
});
beforeEach(() => {
    requests.length = 0;
    fixture.token = "synthetic-web-session";
    fixture.admin = true;
    sessionStorage.clear();
});
afterEach(cleanup);
afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>(resolve => { server.close(() => resolve()); });
});

describe("web governance with Supabase authentication", () => {
    it("restores US consent, MCP, Akta i dowody, and the existing settings action for an admin", async () => {
        render(<><PerimeterBar /><EgressConfigBanner /></>);
        const audit = await screen.findByTestId("perimeter-audit-link");
        expect(audit.getAttribute("href")).toBe("/admin/audit");
        expect(audit.textContent).toContain("Akta i dowody");
        expect(screen.getByTestId("perimeter-gateway-link").textContent).toContain("MCP");
        expect(screen.getByTestId("perimeter-bar").getAttribute("data-posture")).toBe("cloud");
        const action = await screen.findByText("Zmień w Modele i klucze");
        expect(action.getAttribute("href")).toBe("/account/models");
        expect(screen.getByTestId("egress-config-banner").textContent).toContain("DOZWOLENI");
        expect(requests.length).toBeGreaterThanOrEqual(3);
        expect(requests.every(r => r.authenticated && r.status === 200)).toBe(true);
    });

    it("keeps the posture unknown and hides admin links when there is no valid session", async () => {
        fixture.token = null;
        render(<><PerimeterBar /><EgressConfigBanner /></>);
        await waitFor(() => expect(requests.length).toBeGreaterThanOrEqual(3));
        expect(screen.getByTestId("perimeter-bar").getAttribute("data-posture")).toBe("unknown");
        expect(screen.queryByTestId("perimeter-audit-link")).toBeNull();
        expect(screen.queryByTestId("egress-config-banner")).toBeNull();
        expect(requests.every(r => !r.authenticated && r.status === 401)).toBe(true);
    });

    it("shows consent to a signed-in non-admin while retaining the backend admin boundary", async () => {
        fixture.admin = false;
        render(<><PerimeterBar /><EgressConfigBanner /></>);
        await screen.findByTestId("egress-config-banner");
        await waitFor(() => expect(requests.some(r => r.status === 403)).toBe(true));
        expect(screen.getByTestId("perimeter-bar").getAttribute("data-posture")).toBe("cloud");
        expect(screen.queryByTestId("perimeter-audit-link")).toBeNull();
    });

    it("loads audit entries through the same authenticated HTTP path", async () => {
        const filter = { event_type: "all" as const, actor_user_id: "", since: "", until: "", limit: 1, cursor: null };
        const { result } = renderHook(() => useAuditLog(filter));
        await waitFor(() => expect(result.current.events.map(e => e.id)).toEqual([7]));
        expect(result.current.error).toBeNull();
        expect(requests.some(r => r.path.endsWith("/api/audit/log") && r.authenticated)).toBe(true);
    });

    it("keeps bearer tokens inside the configured backend origin and path", async () => {
        expect((await authenticatedFetch(`${fixture.base}/api/config/egress`, {
            headers: new Headers({ Accept: "application/json" }),
        })).status).toBe(200);
        const before = requests.length;
        await expect(authenticatedFetch("https://external.invalid/api/status")).rejects.toThrow(/backend/);
        await expect(authenticatedFetch(`${fixture.base}-other/api/status`)).rejects.toThrow(/backend/);
        expect(requests.length).toBe(before);
    });
});
