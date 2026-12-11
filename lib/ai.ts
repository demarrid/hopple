/**
 * Asking a model for a short JSON answer. Same configuration as jhusga's
 * lib/ai.ts (AI_PROVIDER = anthropic | openai | gemini, AI_API_KEY, AI_MODEL),
 * trimmed to what hopple needs: one quick question, plain fetch, no retries.
 */
type Provider = "anthropic" | "openai" | "gemini";

const DEFAULT_MODELS: Record<Provider, string> = {
    anthropic: "claude-haiku-4-5",
    openai: "gpt-5.6-luna",
    gemini: "gemini-2.5-flash",
};

function provider(): Provider | null {
    const configured = (process.env.AI_PROVIDER || "openai").toLowerCase();
    return configured === "anthropic" || configured === "openai" || configured === "gemini" ? configured : null;
}

export function aiConfigured(): boolean {
    return Boolean(process.env.AI_API_KEY && provider());
}

/** The model's text reply. Throws on HTTP errors and timeouts. */
export async function askModel(request: { system: string; user: string; timeoutMs: number }): Promise<string> {
    const active = provider();
    const key = process.env.AI_API_KEY;
    if (!active || !key) throw new Error("AI is not configured");
    const model = process.env.AI_MODEL || DEFAULT_MODELS[active];

    if (active === "anthropic") {
        const payload = (await post(
            "https://api.anthropic.com/v1/messages",
            { "x-api-key": key, "anthropic-version": "2023-06-01" },
            { model, max_tokens: 200, system: request.system, messages: [{ role: "user", content: request.user }] },
            request.timeoutMs,
        )) as { content?: { type: string; text?: string }[] };
        return (payload.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join("");
    }

    if (active === "openai") {
        const payload = (await post(
            "https://api.openai.com/v1/chat/completions",
            { authorization: `Bearer ${key}` },
            {
                model,
                // Reasoning models spend this budget thinking first, so leave room.
                max_completion_tokens: 2_000,
                response_format: { type: "json_object" },
                ...(process.env.AI_REASONING_EFFORT ? { reasoning_effort: process.env.AI_REASONING_EFFORT } : {}),
                messages: [
                    { role: "system", content: request.system },
                    { role: "user", content: request.user },
                ],
            },
            request.timeoutMs,
        )) as { choices?: { message?: { content?: string } }[] };
        return payload.choices?.[0]?.message?.content ?? "";
    }

    const payload = (await post(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        { "x-goog-api-key": key },
        {
            systemInstruction: { parts: [{ text: request.system }] },
            contents: [{ role: "user", parts: [{ text: request.user }] }],
            generationConfig: { maxOutputTokens: 2_000, responseMimeType: "application/json" },
        },
        request.timeoutMs,
    )) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    return (payload.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join("");
}

async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number): Promise<unknown> {
    const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
        cache: "no-store",
    });
    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        throw new Error(`${new URL(url).host} returned ${response.status}: ${detail.slice(0, 200)}`);
    }
    return response.json();
}
