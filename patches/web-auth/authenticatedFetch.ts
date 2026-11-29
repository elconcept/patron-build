import { supabase } from "@/lib/supabase";
import { IS_LOCAL_MODE, LOCAL_TOKEN } from "@/lib/localMode";
import { API_BASE } from "@/lib/apiBase";

/** Supabase uses a bearer token in web mode; cookies alone do not authenticate the API. */
export async function getAuthHeader(): Promise<Record<string, string>> {
    if (IS_LOCAL_MODE) return { Authorization: `Bearer ${LOCAL_TOKEN}` };
    const {
        data: { session },
    } = await supabase.auth.getSession();
    return session?.access_token
        ? { Authorization: `Bearer ${session.access_token}` }
        : {};
}

/** Fetch an absolute backend URL, retaining Response semantics for JSON and ZIP exports. */
export async function authenticatedFetch(
    url: string,
    init: RequestInit = {},
): Promise<Response> {
    const base = new URL(API_BASE);
    const target = new URL(url);
    const prefix = base.pathname.replace(/\/+$/, "");
    if (
        target.origin !== base.origin ||
        target.username || target.password ||
        (prefix && target.pathname !== prefix && !target.pathname.startsWith(`${prefix}/`))
    ) {
        throw new Error("Authenticated requests must target the Patron backend.");
    }
    const headers = new Headers(init.headers);
    const auth = await getAuthHeader();
    // Never retain a caller's stale token after the Supabase session has ended.
    headers.delete("Authorization");
    if (auth.Authorization) headers.set("Authorization", auth.Authorization);
    return fetch(url, { cache: "no-store", ...init, headers });
}
