import { clientKey, verifyLoginCode } from "@/lib/auth";
import { body, json, sameOrigin, str } from "@/lib/http";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
    const { email, code } = await body<{ email: string; code: string }>(request);
    const result = await verifyLoginCode(str(email, 200), str(code, 20), clientKey(request));
    return json(result, result.ok ? 200 : 400);
}
