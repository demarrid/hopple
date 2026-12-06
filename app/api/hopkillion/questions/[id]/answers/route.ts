import { addAnswers } from "@/lib/hopkillion/community";
import { body, json, requireUser, sameOrigin, str } from "@/lib/http";

export async function POST(request: Request, ctx: RouteContext<"/api/hopkillion/questions/[id]/answers">) {
    if (!sameOrigin(request)) return json({ ok: false, error: "Bad origin." }, 403);
    const user = await requireUser();
    if (user instanceof Response) return user;
    const { id } = await ctx.params;
    const { lines } = await body<{ lines: string }>(request);
    const result = await addAnswers(user, id, str(lines, 20_000));
    return json(result, result.ok ? 200 : 400);
}
