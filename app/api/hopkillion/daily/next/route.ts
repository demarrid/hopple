import { nextPrompt } from "@/lib/hopkillion/daily";
import { json, requireUser, sameOrigin } from "@/lib/http";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const result = await nextPrompt(user.id);
    return json(result, result.ok ? 200 : 400);
}
