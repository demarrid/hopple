/** fetch + JSON for client components; never throws, returns { error } instead. */
export async function api<T = Record<string, unknown>>(
    url: string,
    init?: { method?: string; body?: unknown; signal?: AbortSignal },
): Promise<T & { error?: string; httpStatus: number }> {
    try {
        const response = await fetch(url, {
            method: init?.method ?? (init?.body !== undefined ? "POST" : "GET"),
            headers: init?.body !== undefined ? { "content-type": "application/json" } : undefined,
            body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
            signal: init?.signal,
            cache: "no-store",
        });
        const data = (await response.json().catch(() => ({}))) as T & { error?: string };
        return { ...data, httpStatus: response.status };
    } catch (error) {
        if ((error as Error).name === "AbortError") throw error;
        return { error: "Network error — check your connection.", httpStatus: 0 } as T & { error: string; httpStatus: number };
    }
}
