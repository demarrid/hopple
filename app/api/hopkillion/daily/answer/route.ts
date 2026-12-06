import { recordAnswer } from "@/lib/hopkillion/daily";
import { body, json, requireUser, sameOrigin, str } from "@/lib/http";

export async function POST(request: Request) {
    if (!sameOrigin(request)) return json({ error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { answer } = await body<{ answer: string }>(request);
    const result = await recordAnswer(user.id, str(answer, 200));
    return json(result, result.ok ? 200 : 400);
}
