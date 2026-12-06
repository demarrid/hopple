import { currentUser, type Viewer } from "@/lib/auth";

export function json(body: unknown, status = 200): Response {
    return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export async function body<T = Record<string, unknown>>(request: Request): Promise<Partial<T>> {
    try {
        const parsed = await request.json();
        return parsed && typeof parsed === "object" ? (parsed as Partial<T>) : {};
    } catch {
        return {};
    }
}

export const str = (v: unknown, max = 2000) => (typeof v === "string" ? v.slice(0, max) : "");

/** The signed-in user, or a 401 response to return as-is. */
export async function requireUser(): Promise<Viewer | Response> {
    const user = await currentUser();
    return user ?? json({ error: "Sign in with your Hopkins email first." }, 401);
}

/** Cheap CSRF guard for cookie-authenticated POSTs: same-origin requests only. */
export function sameOrigin(request: Request): boolean {
    const origin = request.headers.get("origin");
    if (!origin) return true;
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    try {
        return new URL(origin).host === host;
    } catch {
        return false;
    }
}
