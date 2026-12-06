import { clientKey, requestLoginCode } from "@/lib/auth";
import { body, json, str } from "@/lib/http";

export async function POST(request: Request) {
    const { email } = await body<{ email: string }>(request);
    const result = await requestLoginCode(str(email, 200), clientKey(request));
    return json(result, result.ok ? 200 : 400);
}
